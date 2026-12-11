import "server-only";
import { and, asc, desc, eq, gte, inArray, lt, max } from "drizzle-orm";
import { db } from "@/db";
import { activities, goals, plannedSessions, settings, trainingPlans } from "@/db/schema";
import { requireAuth, requireViewer } from "./auth";
import { addDays, parisDay, parisMidnight, weekStartOf } from "./dates";
import { feelingsSince } from "./feeling";
import { DEFAULT_PACE_S, estimateDistance, round5min, usualPace } from "./training/pace";
import { strainOf, type Strain } from "./training/feeling";
import { draftPlan, latestStart, weeksToCurrent } from "./training/draft";
import { generatePlan, MIN_WEEKS, paceHint, recoveryPlan, startingLongRun, type GeneratedSession } from "./training/generate";
import { matchWeek, sessionDate, sessionState, type SessionState } from "./training/match";
import { applyRaces, type DatedSession, type SecondaryRace } from "./training/races";

type RunType = (typeof activities.$inferSelect)["type"];

export type PlanSession = {
  /** Négatif pour une course secondaire (elle n'est pas enregistrée dans le plan). */
  id: number;
  week: number;
  day: number;
  date: string;
  type: RunType;
  /** Durée prévue (s) ; null pour une course. */
  targetDurationS: number | null;
  /** Distance de la course, ou estimation à l'allure habituelle. */
  targetDistanceM: number;
  description: string | null;
  /** Course secondaire intégrée au plan. */
  race: DatedSession["race"] | null;
  /** Séance de préparation, la veille d'une course. */
  eve: boolean;
  state: SessionState;
  /** Durée prévue ou, pour une course, temps couru, temps visé ou estimation à l'allure habituelle (s). */
  estimatedS: number;
  run: {
    id: number;
    date: string;
    distanceM: number;
    durationS: number;
    avgHr: number | null;
    /** Part du temps passée en zones 1 et 2, puis en zones 4 et 5, en %. */
    easyPct: number | null;
    hardPct: number | null;
  } | null;
};

export type PlanWeek = { number: number; start: string; plannedS: number; doneS: number; doneM: number; sessions: PlanSession[] };

export type PlanView = {
  id: number;
  startDate: string;
  today: string;
  /** Semaine en cours (1…n), ou null si le plan n'a pas commencé ou est terminé. */
  currentWeek: number | null;
  weeks: PlanWeek[];
  /** Semaines de récupération après la course principale, calculées (rien n'est enregistré). */
  recovery: PlanWeek[];
  done: number;
  missed: number;
  next: PlanSession | null;
  /** Première séance prévue à la création du plan (celles d'avant viennent du plan précédent). */
  firstDay: string | null;
  days: number[];
  longDay: number;
  /** Course principale telle qu'elle était à la création du plan. */
  mainRace: { date: string; distanceM: number; description: string | null } | null;
  /** Proposition d'allègement : douleur ou séances trop dures (ressenti), ou semaine trop peu courue. */
  adjustment: Strain | { reason: "volume"; doneS: number; plannedS: number; done: number; planned: number } | null;
};

export type PlanGoal = { id: number; race: string; raceDate: string; distanceM: number; targetTimeS: number | null };

export type PlanPage = {
  goal: PlanGoal | null;
  plan: PlanView | null;
  /** Prochaine course enregistrée (aujourd'hui compris), principale ou secondaire. */
  nextRace: { name: string; date: string; main: boolean } | null;
  /** La course principale (ou son temps visé) a changé depuis la création du plan. */
  goalChanged: boolean;
  /** Jours possibles pour commencer un nouveau plan ; null si la course est trop proche ou passée. */
  start: { min: string; max: string; suggested: string } | null;
};

/** Semaine trop peu courue : moins de 60 % du temps prévu, ou moins de la moitié des séances. */
const LOW_VOLUME = 0.6;
const LOW_SESSIONS = 0.5;
/** Jours de ressenti pris en compte pour proposer un allègement. */
const FEELING_DAYS = 7;

async function activeGoal(): Promise<PlanGoal | null> {
  const [g] = await db
    .select({ id: goals.id, race: goals.race, raceDate: goals.raceDate, distanceM: goals.distanceM, targetTimeS: goals.targetTimeS })
    .from(goals)
    .where(eq(goals.active, true))
    .orderBy(desc(goals.id))
    .limit(1);
  return g ?? null;
}

async function nextRaceFrom(today: string): Promise<PlanPage["nextRace"]> {
  const [g] = await db
    .select({ name: goals.race, date: goals.raceDate, main: goals.active })
    .from(goals)
    .where(gte(goals.raceDate, today))
    .orderBy(asc(goals.raceDate), desc(goals.active))
    .limit(1);
  return g ?? null;
}

/** Courses secondaires : toutes celles qui ne sont pas l'objectif principal. */
export async function secondaryRaces(): Promise<SecondaryRace[]> {
  await requireViewer();
  const rows = await db.select().from(goals).where(eq(goals.active, false)).orderBy(asc(goals.raceDate));
  return rows.map((g) => ({
    id: g.id,
    name: g.race,
    date: g.raceDate,
    distanceM: g.distanceM,
    targetTimeS: g.targetTimeS,
    since: parisDay(g.createdAt).ymd,
  }));
}

async function activePlan() {
  const [plan] = await db
    .select()
    .from(trainingPlans)
    .where(eq(trainingPlans.active, true))
    .orderBy(desc(trainingPlans.id))
    .limit(1);
  return plan ?? null;
}

const planRows = (planId: number) =>
  db
    .select()
    .from(plannedSessions)
    .where(eq(plannedSessions.planId, planId))
    .orderBy(asc(plannedSessions.week), asc(plannedSessions.dayOfWeek));

/** Allure habituelle en footing (s/km), d'après les dernières séances. */
async function currentPace(): Promise<number> {
  const rows = await db
    .select({ name: activities.name, distanceM: activities.distanceM, paceSPerKm: activities.avgPaceSPerKm })
    .from(activities)
    .where(eq(activities.type, "footing"))
    .orderBy(desc(activities.startedAt))
    .limit(30);
  return usualPace(rows);
}

/** Les entraînements sont en durée : leur distance est estimée à l'allure habituelle `pace`. */
const toDated = (startDate: string, rows: (typeof plannedSessions.$inferSelect)[], pace: number): DatedSession[] =>
  rows.map((s) => {
    const stored = s.targetDistanceM ?? 0;
    // Séance enregistrée sans durée (avant la migration 0005).
    const durationS = s.type === "course" ? null : (s.targetDurationS ?? round5min((stored / 1000) * DEFAULT_PACE_S));
    return {
      id: s.id,
      date: sessionDate(startDate, s.week, s.dayOfWeek),
      type: s.type,
      durationS,
      distanceM: durationS === null ? stored : estimateDistance(durationS, pace),
      description: s.description,
    };
  });

/** Lignes à enregistrer pour des séances générées. */
const toRows = (planId: number, sessions: GeneratedSession[], pace: number) =>
  sessions.map((s) => ({
    planId,
    week: s.week,
    dayOfWeek: s.day,
    type: s.type,
    targetDurationS: s.durationS,
    targetDistanceM: s.durationS === null ? s.distanceM : estimateDistance(s.durationS, pace),
    description: s.description,
  }));

/** Identifiants des séances de récupération : négatifs, loin de ceux des courses secondaires. */
const RECOVERY_ID = -1_000_000;

/** Séances enregistrées, suivies de la récupération après la course principale. */
function planSessions(plan: { startDate: string; weeks: number }, rows: (typeof plannedSessions.$inferSelect)[], pace: number) {
  const stored = toDated(plan.startDate, rows, pace);
  // Sans la première semaine : elle peut contenir des séances du plan précédent, sur d'autres jours.
  const usual = rows.filter((s) => s.week > 1 && s.week < plan.weeks);
  const days = [...new Set(usual.map((s) => s.dayOfWeek))].sort((a, b) => a - b);
  const main = stored.find((s) => s.type === "course");
  const { weeks, sessions } = main && days.length ? recoveryPlan(main.distanceM, days) : { weeks: 0, sessions: [] };
  const start = addDays(plan.startDate, plan.weeks * 7);
  const recovery = sessions.map(
    ({ week, day, ...s }, i): DatedSession => ({
      ...s,
      distanceM: estimateDistance(s.durationS ?? 0, pace),
      id: RECOVERY_ID - i,
      date: sessionDate(start, week, day),
    }),
  );
  return {
    sessions: [...stored, ...recovery],
    main,
    days,
    longDay: usual.find((s) => s.type === "sortie_longue")?.dayOfWeek ?? 7,
    recoveryWeeks: weeks,
    range: { start: plan.startDate, end: addDays(start, weeks * 7 - 1) },
  };
}

/** Séances du plan actif et de sa récupération, sans les courses secondaires. */
export async function plannedBase(): Promise<{ sessions: DatedSession[]; start: string; end: string; pace: number } | null> {
  await requireViewer();
  const [plan, pace] = await Promise.all([activePlan(), currentPace()]);
  if (!plan) return null;
  const { sessions, range } = planSessions(plan, await planRows(plan.id), pace);
  return { sessions, ...range, pace };
}

/** Plan actif, courses secondaires intégrées et séances rapprochées des courses Garmin. `null` s'il n'y a pas de plan. */
export async function getPlan(): Promise<PlanView | null> {
  return loadPlan(true);
}

/** `withRaces: false` : séances telles qu'enregistrées, sans les courses secondaires ni les veilles de course. */
async function loadPlan(withRaces: boolean): Promise<PlanView | null> {
  await requireViewer();
  const { ymd: today } = parisDay(new Date());
  const [plan, pace] = await Promise.all([activePlan(), currentPace()]);
  if (!plan) return null;

  const rows = await planRows(plan.id);
  const { sessions: stored, main, days, longDay, recoveryWeeks: recoveryCount, range } = planSessions(plan, rows, pace);

  const [races, [sync], runs] = await Promise.all([
    withRaces ? secondaryRaces() : [],
    db.select({ at: settings.garminLastSyncAt }).from(settings).where(eq(settings.id, 1)),
    db
      .select({
        id: activities.id,
        startedAt: activities.startedAt,
        distanceM: activities.distanceM,
        durationS: activities.durationS,
        avgHr: activities.avgHr,
        hrZones: activities.hrZones,
      })
      .from(activities)
      .where(
        and(
          gte(activities.startedAt, parisMidnight(plan.startDate)),
          lt(activities.startedAt, parisMidnight(addDays(range.end, 1))),
        ),
      )
      .orderBy(asc(activities.startedAt)),
  ]);

  const dated = runs.map((r) => ({ ...r, date: parisDay(r.startedAt).ymd }));

  const syncedOn = sync?.at ? parisDay(sync.at).ymd : null;

  const everything = withRaces ? applyRaces(stored, races, { ...range, pace }) : stored;

  const buildWeek = (number: number): PlanWeek => {
    const start = addDays(plan.startDate, (number - 1) * 7);
    const end = addDays(start, 7);
    const weekRuns = dated.filter((r) => r.date >= start && r.date < end);
    const planned = everything.filter((s) => s.date >= start && s.date < end);
    const matches = matchWeek(planned, weekRuns);

    const sessions = planned.map(({ id, date, type, durationS, distanceM, description, race, eve }): PlanSession => {
      const run = weekRuns.find((r) => r.id === matches.get(id));
      const z = (run?.hrZones ?? null) as Record<string, number> | null;
      const total = z ? Object.values(z).reduce((a, b) => a + b, 0) : 0;
      return {
        id,
        week: number,
        day: parisDay(new Date(`${date}T12:00:00Z`)).weekday,
        date,
        type,
        targetDurationS: durationS,
        targetDistanceM: distanceM,
        description,
        race: race ?? null,
        eve: eve ?? false,
        state: sessionState(date, run !== undefined, today, syncedOn),
        estimatedS: durationS ?? run?.durationS ?? race?.targetTimeS ?? (distanceM / 1000) * pace,
        run: run
          ? {
              id: run.id,
              date: run.date,
              distanceM: run.distanceM,
              durationS: run.durationS,
              avgHr: run.avgHr,
              easyPct: z && total > 0 ? Math.round((((z.z1 ?? 0) + (z.z2 ?? 0)) / total) * 100) : null,
              hardPct: z && total > 0 ? Math.round((((z.z4 ?? 0) + (z.z5 ?? 0)) / total) * 100) : null,
            }
          : null,
      };
    });
    return {
      number,
      start,
      plannedS: sessions.reduce((a, s) => a + s.estimatedS, 0),
      doneS: weekRuns.reduce((a, r) => a + r.durationS, 0),
      doneM: weekRuns.reduce((a, r) => a + r.distanceM, 0),
      sessions,
    };
  };
  const weeks = Array.from({ length: plan.weeks }, (_, i) => buildWeek(i + 1));
  const recoveryWeeks = Array.from({ length: recoveryCount }, (_, i) => buildWeek(plan.weeks + i + 1));

  const current = weeks.find((w) => today >= w.start && today < addDays(w.start, 7)) ?? null;
  const all = weeks.flatMap((w) => w.sessions);

  // Allègement, s'il reste au moins 3 semaines avant la course. Le ressenti passe en premier ; seul
  // celui noté depuis la dernière réponse compte, pour ne pas reposer la même question.
  let adjustment: PlanView["adjustment"] = null;
  const createdOn = parisDay(plan.createdAt).ymd;
  const canAdjust = current !== null && plan.weeks - current.number + 1 >= MIN_WEEKS;
  if (canAdjust) {
    const answers = rows.filter((s) => s.proposedChange !== null).map((s) => s.updatedAt.getTime());
    const since = new Date(Math.max(plan.createdAt.getTime(), ...answers));
    adjustment = strainOf(await feelingsSince(addDays(today, -FEELING_DAYS), since));
  }
  // Sinon, semaine précédente trop peu courue.
  if (!adjustment && canAdjust && current.number >= 2) {
    const prev = weeks[current.number - 2];
    const reviewed = rows.some((s) => s.week === current.number && s.proposedChange !== null);
    const planned = prev.sessions.length;
    const done = prev.sessions.filter((s) => s.state === "fait").length;
    const low = prev.doneS < prev.plannedS * LOW_VOLUME || done < planned * LOW_SESSIONS;
    // Dernières séances pas encore reçues de Garmin : on ne juge pas la semaine.
    const complete = prev.sessions.every((s) => s.state !== "attente");
    if (!reviewed && complete && planned > 0 && low) {
      adjustment = { reason: "volume", doneS: prev.doneS, plannedS: prev.plannedS, done, planned };
    }
  }

  return {
    id: plan.id,
    startDate: plan.startDate,
    today,
    currentWeek: current?.number ?? null,
    weeks,
    recovery: recoveryWeeks,
    done: all.filter((s) => s.state === "fait").length,
    missed: all.filter((s) => s.state === "manque").length,
    next: [...all, ...recoveryWeeks.flatMap((w) => w.sessions)].find((s) => s.state === "prevu") ?? null,
    firstDay: all.find((s) => s.date >= createdOn)?.date ?? null,
    days,
    longDay,
    mainRace: main ? { date: main.date, distanceM: main.distanceM, description: main.description } : null,
    adjustment,
  };
}

/** Allure visée écrite dans la séance de la course (« 5:27 »), ou null. */
const targetOf = (text: string | null) => text?.match(/Allure visée : (\d+:\d\d)/)?.[1] ?? null;

export async function getPlanPage(): Promise<PlanPage> {
  await requireViewer();
  const { ymd: today } = parisDay(new Date());
  const [goal, plan, nextRace] = await Promise.all([activeGoal(), getPlan(), nextRaceFrom(today)]);
  const planned = plan?.mainRace;
  // Plan pas encore commencé : on repropose son premier jour, pour ne pas le perdre en le refaisant.
  const firstDay = plan?.firstDay;
  const max = goal ? latestStart(goal.raceDate) : today;
  return {
    goal,
    plan,
    nextRace,
    goalChanged: Boolean(
      plan &&
        goal &&
        (planned?.date !== goal.raceDate ||
          Math.abs(planned.distanceM - goal.distanceM) > 1 ||
          targetOf(planned.description) !== targetOf(paceHint(goal.targetTimeS, goal.distanceM))),
    ),
    start: goal && max >= today ? { min: today, max, suggested: firstDay && firstDay > today && firstDay <= max ? firstDay : today } : null,
  };
}

/** Durée de la plus longue séance des `days` derniers jours. */
async function longestSince(today: string, days: number): Promise<number> {
  const [r] = await db
    .select({ d: max(activities.durationS) })
    .from(activities)
    .where(gte(activities.startedAt, parisMidnight(addDays(today, -days))));
  return r?.d ?? 0;
}

/**
 * Séances de la semaine en cours à garder quand le plan est refait : jour passé ou séance déjà
 * faite, avant le début du nouveau plan.
 */
async function sessionsToKeep(today: string, firstDay: string): Promise<PlanSession[]> {
  const plan = await loadPlan(false);
  const monday = weekStartOf(new Date(`${today}T12:00:00Z`));
  const week = plan && [...plan.weeks, ...plan.recovery].find((w) => w.start === monday);
  return (week?.sessions ?? []).filter(
    (s) => s.type !== "course" && s.date < firstDay && (s.date < today || s.state === "fait"),
  );
}

/**
 * Crée un plan du jour `from` jusqu'à la course et désactive l'ancien, dont les séances déjà passées
 * cette semaine sont reprises. Renvoie un message d'erreur, ou null. */
export async function createPlan(days: number[], longDay: number, from: string): Promise<string | null> {
  await requireAuth();
  const goal = await activeGoal();
  if (!goal) return "Enregistre d’abord ta course principale dans Courses.";
  const { ymd: today } = parisDay(new Date());
  if (from < today) return "Choisis une date de début à partir d’aujourd’hui.";
  const draft = draftPlan(goal.raceDate, from, days);
  if (!draft) return "La course est trop proche de cette date pour construire un plan (3 semaines minimum).";

  const [longest, pace, past] = await Promise.all([
    longestSince(today, 42),
    currentPace(),
    sessionsToKeep(today, draft.firstDay),
  ]);
  const sessions = generatePlan({
    weeks: draft.weeks,
    raceDay: parisDay(new Date(`${goal.raceDate}T12:00:00Z`)).weekday,
    raceDistanceM: goal.distanceM,
    targetTimeS: goal.targetTimeS,
    days,
    longDay,
    startLongS: startingLongRun(longest),
  }).filter((s) => sessionDate(draft.startDate, s.week, s.day) >= draft.firstDay);

  const gap = weeksToCurrent(draft.startDate, weekStartOf(new Date(`${today}T12:00:00Z`)));
  const kept = gap === null ? [] : past;
  const added = kept.length ? (gap ?? 0) : 0;

  await db.transaction(async (tx) => {
    await tx.update(trainingPlans).set({ active: false, updatedAt: new Date() }).where(eq(trainingPlans.active, true));
    const [plan] = await tx
      .insert(trainingPlans)
      .values({ goalId: goal.id, name: `Plan ${goal.race}`, startDate: addDays(draft.startDate, -7 * added), weeks: draft.weeks + added })
      .returning({ id: trainingPlans.id });
    await tx.insert(plannedSessions).values([
      ...kept.map((s) => ({
        planId: plan.id,
        week: 1,
        dayOfWeek: s.day,
        type: s.type,
        targetDurationS: s.targetDurationS,
        targetDistanceM: s.targetDistanceM,
        description: s.description,
      })),
      ...toRows(plan.id, sessions.map((s) => ({ ...s, week: s.week + added })), pace),
    ]);
  });
  return null;
}

/** Répond à la proposition d'allègement de la semaine en cours. */
export async function answerAdjustment(accept: boolean): Promise<void> {
  await requireAuth();
  if (!(await getPlan())?.adjustment) return;
  // On modifie les séances enregistrées, pas la version où les courses secondaires sont intégrées.
  const plan = await loadPlan(false);
  if (!plan?.currentWeek) return;
  const { currentWeek, today } = plan;
  // Lus avant la transaction : une requête hors `tx` y attendrait une autre connexion.
  const [goal, longest, pace] = await Promise.all([activeGoal(), longestSince(today, 28), currentPace()]);

  await db.transaction(async (tx) => {
    if (accept) {
      // Séances à venir seulement : le passé du plan et les séances déjà faites ne bougent pas.
      const future = plan.weeks.flatMap((w) => w.sessions).filter((s) => s.date >= today && s.state === "prevu");
      const race = future.find((s) => s.type === "course");
      if (!race) return;
      const taken = new Set(
        plan.weeks.flatMap((w) => w.sessions).filter((s) => s.state !== "prevu").map((s) => `${s.week}-${s.day}`),
      );
      const plannedLong = future.find((s) => s.type === "sortie_longue")?.targetDurationS ?? Infinity;
      const fresh = generatePlan({
        weeks: plan.weeks.length - currentWeek + 1,
        raceDay: race.day,
        raceDistanceM: race.targetDistanceM,
        targetTimeS: goal?.targetTimeS ?? null,
        days: plan.days,
        longDay: plan.longDay,
        startLongS: Math.min(startingLongRun(longest), plannedLong),
      })
        .map((s) => ({ ...s, week: s.week + currentWeek - 1 }))
        .filter((s) => sessionDate(plan.startDate, s.week, s.day) >= today && !taken.has(`${s.week}-${s.day}`));
      await tx.delete(plannedSessions).where(inArray(plannedSessions.id, future.map((s) => s.id)));
      await tx.insert(plannedSessions).values(toRows(plan.id, fresh, pace));
    }
    // Mémorise la réponse : la proposition ne revient pas cette semaine.
    await tx
      .update(plannedSessions)
      .set({ proposedChange: { reponse: accept ? "acceptee" : "refusee" }, updatedAt: new Date() })
      .where(and(eq(plannedSessions.planId, plan.id), eq(plannedSessions.week, currentWeek)));
  });
}
