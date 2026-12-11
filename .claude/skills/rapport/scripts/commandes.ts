import { readFileSync } from "node:fs";
import { and, asc, desc, eq, gte, lt } from "drizzle-orm";
import { db } from "@/db";
import { activities, sessionFeedback, settings, weeklyReports } from "@/db/schema";
import { addDays, isDate, parisDay, parisMidnight, weekStartOf } from "@/lib/dates";
import { formatPace } from "@/lib/format";
import { getPlan, type PlanSession } from "@/lib/plan";
import type { PlannedDay, ReportStats } from "@/lib/reports";
import { sessionName, sessionSize } from "@/lib/training/labels";
import { getZones, sessionTarget } from "@/lib/zones";

const MODEL = "claude-opus-5-5 (Claude Code, hors API)";
const DAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

type Draft = {
  semaine: string;
  summary: string;
  body: string;
  strengths: string[];
  watchouts: string[];
  score: number | null;
  nextWeekPlan: PlannedDay[];
  notes: Record<string, string>;
};

const today = () => parisDay(new Date()).ymd;

/** Séances du lundi au dimanche (heure de Paris), avec leur ressenti. */
const runsOf = (monday: string, weeks = 1) =>
  db
    .select({ a: activities, f: sessionFeedback })
    .from(activities)
    .leftJoin(sessionFeedback, eq(sessionFeedback.activityId, activities.id))
    .where(
      and(gte(activities.startedAt, parisMidnight(monday)), lt(activities.startedAt, parisMidnight(addDays(monday, 7 * weeks)))),
    )
    .orderBy(asc(activities.startedAt));
type Row = Awaited<ReturnType<typeof runsOf>>[number];

const sum = (rows: Row[], of: (r: Row["a"]) => number) => rows.reduce((t, r) => t + of(r.a), 0);

function zonePct(rows: Row[]): number[] | null {
  const s = ["z1", "z2", "z3", "z4", "z5"].map((k) => sum(rows, (a) => (a.hrZones as Record<string, number> | null)?.[k] ?? 0));
  const total = s.reduce((a, b) => a + b, 0);
  return total > 0 ? s.map((x) => Math.round((x / total) * 100)) : null;
}

async function planWeek(monday: string) {
  const plan = await getPlan();
  return [...(plan?.weeks ?? []), ...(plan?.recovery ?? [])].find((w) => w.start === monday) ?? null;
}

async function statsOf(monday: string, rows: Row[]): Promise<ReportStats> {
  const [before, week] = [await runsOf(addDays(monday, -7)), await planWeek(monday)];
  const distanceM = sum(rows, (a) => a.distanceM);
  const durationS = sum(rows, (a) => a.durationS);
  const beforeM = sum(before, (a) => a.distanceM);
  const z = zonePct(rows);
  return {
    distanceM: Math.round(distanceM),
    durationS,
    sessions: rows.length,
    sessionsPlanned: week?.sessions.length || null,
    avgPaceSPerKm: distanceM > 0 ? Math.round(durationS / (distanceM / 1000)) : null,
    easyPct: z && z[0] + z[1],
    longestRunM: rows.length ? Math.round(Math.max(...rows.map((r) => r.a.distanceM))) : null,
    distanceDeltaPct: beforeM > 0 ? Math.round((distanceM / beforeM - 1) * 100) : null,
  };
}

async function existing(monday: string) {
  const [r] = await db.select().from(weeklyReports).where(eq(weeklyReports.weekStart, monday)).limit(1);
  return r ?? null;
}

const minutes = (s: number) => `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, "0")}`;
const km = (m: number) => `${(m / 1000).toFixed(1).replace(".", ",")} km`;

async function read(arg?: string) {
  if (arg && !isDate(arg)) throw new Error(`Date illisible : ${arg} (attendu AAAA-MM-JJ)`);
  const now = today();
  const current = weekStartOf(new Date());
  const monday = arg
    ? weekStartOf(new Date(`${arg}T12:00:00Z`))
    : parisDay(new Date()).weekday === 7
      ? current
      : addDays(current, -7);
  if (monday > current) throw new Error("Cette semaine n'a pas commencé.");

  const rows = await runsOf(monday);
  const [zones, week, nextWeek, report, [conf], past, [previous]] = [
    await getZones(),
    await planWeek(monday),
    await planWeek(addDays(monday, 7)),
    await existing(monday),
    await db.select({ sync: settings.garminLastSyncAt }).from(settings).limit(1),
    await runsOf(addDays(monday, -28), 4),
    await db.select().from(weeklyReports).where(lt(weeklyReports.weekStart, monday)).orderBy(desc(weeklyReports.weekStart)).limit(1),
  ];

  const end = addDays(monday, 6);
  const weekOver = parisMidnight(addDays(monday, 7));
  const alerts: string[] = [];
  if (report) alerts.push("Un rapport existe déjà pour cette semaine : demander avant de le remplacer.");
  if (now <= end) alerts.push(now === end ? "On est dimanche : une séance peut encore être courue aujourd'hui." : "La semaine n'est pas finie.");
  if (!conf?.sync || (conf.sync < weekOver && Date.now() - conf.sync.getTime() > 6 * 3600 * 1000)) {
    alerts.push(`Synchro Garmin trop ancienne (${conf?.sync ? conf.sync.toISOString() : "jamais"}) : des séances manquent peut-être.`);
  }
  const unrated = rows.filter((r) => !r.f);
  if (unrated.length) alerts.push(`Ressenti manquant : séance(s) ${unrated.map((r) => r.a.id).join(", ")}.`);
  if (!week) alerts.push("Aucune semaine de plan ne correspond : le plan n'existait pas encore, ou il a été refait.");
  if (!rows.length) alerts.push("Aucune séance courue cette semaine.");

  const planned = (s: PlanSession) => ({
    jour: DAYS[s.day - 1],
    date: s.date,
    seance: `${sessionName(s)} ${sessionSize(s.targetDurationS, s.targetDistanceM)}`,
    consigne: s.description,
    cible: sessionTarget(zones, s),
    etat: s.state,
    seanceCourue: s.run?.id ?? null,
  });

  const out = {
    semaine: { lundi: monday, dimanche: end, aujourdhui: now },
    alertes: alerts,
    stats: await statsOf(monday, rows),
    seances: rows.map(({ a, f }) => ({
      id: a.id,
      jour: DAYS[parisDay(a.startedAt).weekday - 1],
      date: parisDay(a.startedAt).ymd,
      type: a.type,
      nom: a.name,
      distance: km(a.distanceM),
      duree: minutes(a.durationS),
      allure: a.avgPaceSPerKm ? `${formatPace(a.avgPaceSPerKm)} /km` : null,
      fcMoyenne: a.avgHr,
      fcMax: a.maxHr,
      deniveleM: a.elevationGainM,
      cadence: a.avgCadence,
      zonesPct: zonePct([{ a, f }]),
      splits: ((a.splits ?? []) as { km: number; distanceM: number; durationS: number; avgHr: number | null }[]).map(
        (s) => `km ${s.km}${s.distanceM < 950 ? ` (${Math.round(s.distanceM)} m)` : ""} : ${formatPace(s.durationS / (s.distanceM / 1000))} /km, ${s.avgHr ?? "?"} bpm`,
      ),
      ressenti: f && { effortSur5: f.effort, douleurSur2: f.pain, zone: f.painArea, note: f.note },
      compteRenduActuel: a.claudeNote,
    })),
    prevu: week?.sessions.map(planned) ?? null,
    semaineSuivante: {
      lundi: addDays(monday, 7),
      seances: nextWeek?.sessions.map(planned) ?? null,
      programme:
        nextWeek?.sessions.map((s) => ({
          day: s.day,
          title: `${sessionName(s)} ${sessionSize(s.targetDurationS, s.targetDistanceM)}`,
          detail: "",
        })) ?? [],
    },
    quatreSemainesAvant: [-28, -21, -14, -7].map((n) => {
      const start = addDays(monday, n);
      const w = past.filter((r) => weekStartOf(r.a.startedAt) === start);
      return { lundi: start, seances: w.length, distance: km(sum(w, (a) => a.distanceM)), duree: minutes(sum(w, (a) => a.durationS)) };
    }),
    reperes: {
      debutDesZones2a5Bpm: zones.limits,
      allureFacileSPerKm: zones.easyPace,
      objectif: zones.race,
    },
    rapportPrecedent: previous && {
      lundi: previous.weekStart,
      score: previous.score,
      resume: previous.summary,
      aSurveiller: previous.watchouts,
    },
  };
  console.log(JSON.stringify(out, null, 1));
}

/** Contrôle le brouillon. Renvoie les erreurs (bloquantes) et les remarques. */
async function check(d: Draft) {
  const errors: string[] = [];
  const remarks: string[] = [];
  if (typeof d.semaine !== "string" || !isDate(d.semaine) || weekStartOf(new Date(`${d.semaine}T12:00:00Z`)) !== d.semaine) {
    throw new Error("« semaine » doit être un lundi (AAAA-MM-JJ).");
  }
  if (d.semaine > today()) throw new Error("Cette semaine n'a pas commencé.");

  const text = (v: unknown, name: string) => {
    if (typeof v !== "string" || !v.trim()) errors.push(`${name} : texte manquant.`);
    else if (/\*\*|^#|^[-*] |\[.+\]\(/m.test(v)) errors.push(`${name} : pas de Markdown, le site affiche du texte simple.`);
  };
  text(d.summary, "summary");
  text(d.body, "body");
  for (const k of ["strengths", "watchouts"] as const) {
    if (!Array.isArray(d[k])) errors.push(`${k} : liste attendue.`);
    else {
      d[k].forEach((x, i) => text(x, `${k}[${i}]`));
      if (new Set(d[k]).size !== d[k].length) errors.push(`${k} : deux points identiques.`);
      if (d[k].length > 3) remarks.push(`${k} : ${d[k].length} points, 3 au plus se lisent mieux.`);
    }
  }
  if (d.score !== null && !(Number.isInteger(d.score) && d.score >= 0 && d.score <= 10)) errors.push("score : entier de 0 à 10, ou null.");

  if (!Array.isArray(d.nextWeekPlan)) errors.push("nextWeekPlan : liste attendue.");
  else {
    d.nextWeekPlan.forEach((p, i) => {
      if (!Number.isInteger(p.day) || p.day < 1 || p.day > 7) errors.push(`nextWeekPlan[${i}] : day de 1 (lundi) à 7.`);
      text(p.title, `nextWeekPlan[${i}].title`);
    });
    const next = await planWeek(addDays(d.semaine, 7));
    const key = (x: { day: number }[]) => x.map((p) => p.day).sort().join(",");
    if (next && key(next.sessions) !== key(d.nextWeekPlan)) {
      remarks.push(`nextWeekPlan : jours ${key(d.nextWeekPlan)}, alors que le plan prévoit ${key(next.sessions)}.`);
    }
  }

  const rows = await runsOf(d.semaine);
  const ids = rows.map((r) => String(r.a.id));
  for (const id of ids) text(d.notes?.[id], `notes["${id}"]`);
  for (const id of Object.keys(d.notes ?? {})) if (!ids.includes(id)) errors.push(`notes["${id}"] : cette séance n'est pas dans la semaine.`);
  return { errors, remarks, rows };
}

async function save(d: Draft, replace: boolean, dry: boolean) {
  const { errors, remarks, rows } = await check(d);
  remarks.forEach((r) => console.log(`Remarque — ${r}`));
  if (errors.length) throw new Error(`À corriger :\n- ${errors.join("\n- ")}`);
  const old = await existing(d.semaine);
  if (dry) {
    console.log(`Brouillon correct : ${rows.length} compte(s) rendu(s).${old ? " Un rapport existe déjà : --remplacer sera nécessaire." : ""} Rien n'a été enregistré.`);
    return;
  }
  if (old && !replace) throw new Error("Un rapport existe déjà pour cette semaine. Après accord de l'utilisateur, relancer avec --remplacer.");

  const values = {
    stats: await statsOf(d.semaine, rows),
    summary: d.summary.trim(),
    body: d.body.trim(),
    strengths: d.strengths,
    watchouts: d.watchouts,
    nextWeekPlan: d.nextWeekPlan.map((p) => ({ day: p.day, title: p.title, ...(p.detail?.trim() ? { detail: p.detail.trim() } : {}) })),
    score: d.score,
    model: MODEL,
    style: "detaille" as const,
    generatedAt: new Date(),
  };
  // Tout ou rien : pas de rapport sans ses comptes rendus.
  await db.transaction(async (tx) => {
    await tx
      .insert(weeklyReports)
      .values({ weekStart: d.semaine, ...values })
      .onConflictDoUpdate({ target: weeklyReports.weekStart, set: values });
    for (const { a } of rows) {
      await tx.update(activities).set({ claudeNote: d.notes[a.id].trim(), updatedAt: new Date() }).where(eq(activities.id, a.id));
    }
  });
  console.log(`Publié : https://coach-20.vercel.app/rapports/${d.semaine} (${rows.length} compte(s) rendu(s)).`);
}

export async function main(args: string[]) {
  const [command, arg] = args.filter((a) => !a.startsWith("--"));
  if (command === "lire") return read(arg);
  if ((command === "verifier" || command === "publier") && arg) {
    return save(JSON.parse(readFileSync(arg, "utf8")) as Draft, args.includes("--remplacer"), command === "verifier");
  }
  throw new Error("Usage : lire [AAAA-MM-JJ] | verifier <fichier.json> | publier <fichier.json> [--remplacer]");
}
