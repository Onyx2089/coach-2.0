import "server-only";
import { asc, desc, eq, gte, max } from "drizzle-orm";
import { db } from "@/db";
import { activities, goals } from "@/db/schema";
import { requireViewer } from "./auth";
import { addDays, parisDay, parisMidnight } from "./dates";
import { formatPace } from "./format";
import { isSustained } from "./training/progress";
import { fitZoneLimits, paceBetween, predictTime, tempoPace, type Effort, type Range, type RunStreams, type ZoneTimes } from "./training/zones";

export type EasyRun = { id: number; date: string; distanceM: number; easyPct: number; midPct: number; hardPct: number };

export type ZonesData = {
  /** Séances qui ont servi à retrouver les limites. */
  sampleSize: number;
  /** Premier bpm des zones 2, 3, 4 et 5. */
  limits: (number | null)[];
  maxHr: number | null;
  /** Part du temps dans chaque zone sur la période, en %. */
  share: number[] | null;
  easyPace: Range | null;
  tempo: Range | null;
  /** Efforts soutenus récents, pour estimer un temps de course. */
  efforts: Effort[];
  race: {
    name: string;
    distanceM: number;
    targetTimeS: number | null;
    /** Temps probable aujourd'hui. */
    predictedS: Range | null;
    pace: Range | null;
  } | null;
  /** Derniers footings et sorties longues, du plus récent au plus ancien. */
  easyRuns: EasyRun[];
  /** Même répartition sur toute la période. */
  easyTotal: Pick<EasyRun, "easyPct" | "midPct" | "hardPct"> | null;
};

export const ZONES_DAYS = 90;
const FIT_RUNS = 15;

const toZones = (z: unknown): ZoneTimes | null => {
  const o = (z ?? {}) as Partial<ZoneTimes>;
  const out = { z1: o.z1 ?? 0, z2: o.z2 ?? 0, z3: o.z3 ?? 0, z4: o.z4 ?? 0, z5: o.z5 ?? 0 };
  return Object.values(out).some((s) => s > 0) ? out : null;
};

const toStreams = (s: unknown): RunStreams | null => {
  const o = s as Partial<RunStreams> | null;
  return o?.t && o.hr && o.v && o.hr.some((h) => h !== null) ? { t: o.t, hr: o.hr, v: o.v } : null;
};

function split(zones: ZoneTimes[]) {
  const sum = (k: keyof ZoneTimes) => zones.reduce((a, z) => a + z[k], 0);
  const [easy, mid, hard] = [sum("z1") + sum("z2"), sum("z3"), sum("z4") + sum("z5")];
  const total = easy + mid + hard;
  return { easyPct: (easy / total) * 100, midPct: (mid / total) * 100, hardPct: (hard / total) * 100 };
}

export async function getZones(): Promise<ZonesData> {
  await requireViewer();
  return loadZones();
}

/** Comme `getZones`, sans vérifier la session. Réservé au cron et aux actions qui ont déjà appelé requireAuth(). */
export const getZonesForCron = () => loadZones();

async function loadZones(): Promise<ZonesData> {
  const { ymd: today } = parisDay(new Date());
  const [rows, [top], [goal]] = await Promise.all([
    db
      .select({
        id: activities.id,
        startedAt: activities.startedAt,
        type: activities.type,
        distanceM: activities.distanceM,
        durationS: activities.durationS,
        avgHr: activities.avgHr,
        hrZones: activities.hrZones,
        streams: activities.streams,
      })
      .from(activities)
      .where(gte(activities.startedAt, parisMidnight(addDays(today, -ZONES_DAYS))))
      .orderBy(asc(activities.startedAt)),
    db.select({ hr: max(activities.maxHr) }).from(activities),
    db.select().from(goals).where(eq(goals.active, true)).orderBy(desc(goals.id)).limit(1),
  ]);

  const runs = rows.map((r) => ({ ...r, zones: toZones(r.hrZones), curves: toStreams(r.streams) }));
  // Les plus récentes seulement : Garmin ajuste les zones au fil du temps.
  const sample = runs.flatMap((r) => (r.zones && r.curves ? [{ zones: r.zones, streams: r.curves }] : [])).slice(-FIT_RUNS);
  const limits = fitZoneLimits(sample);
  const maxHr = top?.hr ?? null;

  const easy = runs.filter((r) => r.type === "footing" || r.type === "sortie_longue");
  const easyZones = easy.flatMap((r) => (r.zones ? [{ ...r, zones: r.zones }] : []));
  const [z2, z3] = limits;
  const easyPace = z2 && z3 ? paceBetween(easy.flatMap((r) => r.curves ?? []), z2, z3) : null;

  // Efforts soutenus : au moins 90 % de la fréquence maximale en moyenne, sur 4,5 km ou plus.
  const efforts = runs.filter((r) => isSustained(r, maxHr));

  const allZones = runs.flatMap((r) => r.zones ?? []);
  const perZone = (["z1", "z2", "z3", "z4", "z5"] as const).map((k) => allZones.reduce((a, z) => a + z[k], 0));
  const total = perZone.reduce((a, b) => a + b, 0);

  const predictedS = goal ? predictTime(efforts, goal.distanceM) : null;
  const perKm = (s: number) => s / ((goal?.distanceM ?? 1000) / 1000);
  return {
    sampleSize: sample.length,
    limits,
    maxHr,
    share: total > 0 ? perZone.map((s) => (s / total) * 100) : null,
    easyPace,
    tempo: tempoPace(efforts),
    efforts: efforts.map(({ distanceM, durationS }) => ({ distanceM, durationS })),
    race: goal
      ? {
          name: goal.race,
          distanceM: goal.distanceM,
          targetTimeS: goal.targetTimeS,
          predictedS,
          pace: goal.targetTimeS
            ? { from: perKm(goal.targetTimeS), to: perKm(goal.targetTimeS) }
            : predictedS && { from: perKm(predictedS.from), to: perKm(predictedS.to) },
        }
      : null,
    easyRuns: easyZones
      .slice(-8)
      .reverse()
      .map((r) => ({ id: r.id, date: parisDay(r.startedAt).ymd, distanceM: r.distanceM, ...split([r.zones]) })),
    easyTotal: easyZones.length ? split(easyZones.map((r) => r.zones)) : null,
  };
}

/** « 8:05 à 9:00 /km », ou « 5:41 /km » si les deux bornes se confondent. */
export function formatRange(r: Range): string {
  const [a, b] = [formatPace(r.from), formatPace(r.to)];
  return a === b ? `${a} /km` : `${a} à ${b} /km`;
}

/** Repères chiffrés d'une séance du plan, ou null (course, données insuffisantes). */
export function sessionTarget(z: ZonesData, s: { type: string; description: string | null }): { bpm?: string; pace?: string } | null {
  if (s.type === "footing" || s.type === "sortie_longue") {
    const top = z.limits[1];
    return top ? { bpm: `sous ${top} bpm`, pace: z.easyPace ? formatRange(z.easyPace) : undefined } : null;
  }
  if (s.type !== "fractionne") return null;
  // Répétitions rapides et tests : pas d'allure à viser, la description suffit.
  const pace = s.description?.includes("allure de la course")
    ? z.race?.pace
    : s.description?.includes("allure soutenue")
      ? z.tempo
      : null;
  return pace ? { pace: formatRange(pace) } : null;
}
