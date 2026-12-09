import "server-only";
import { and, asc, desc, eq, gte, inArray, lt, max } from "drizzle-orm";
import { db } from "@/db";
import { activities, goals, plannedSessions, trainingPlans } from "@/db/schema";
import { requireAuth } from "./auth";
import { addDays, parisDay, parisMidnight, weekStartOf } from "./dates";
import { feelingsSince } from "./feeling";
import { strainOf, type Strain } from "./training/feeling";
import { generatePlan, MAX_WEEKS, MIN_WEEKS, paceHint, recoveryPlan, startingLongRun } from "./training/generate";
import { matchWeek, sessionDate } from "./training/match";
import { applyRaces, type DatedSession, type SecondaryRace } from "./training/races";

type RunType = (typeof activities.$inferSelect)["type"];

export type SessionState = "fait" | "prevu" | "manque";

export type PlanSession = {
  /** Négatif pour une course secondaire (elle n'est pas enregistrée dans le plan). */
  id: number;
  week: number;
  day: number;
  date: string;
  type: RunType;
  targetDistanceM: number;
  description: string | null;
  /** Course secondaire intégrée au plan. */
  race: DatedSession["race"] | null;
  state: SessionState;
  /** Durée estimée (s), d'après l'allure récente en footing. */
  estimatedS: number | null;
  run: {
    id: number;
    date: string;
    distanceM: number;
    durationS: number;
    avgHr: number | null;
    /** Part du temps passée en zones 4 et 5, en %. */
    hardPct: number | null;
  } | null;
};

export type PlanWeek = { number: number; start: string; plannedM: number; doneM: number; sessions: PlanSession[] };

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
  /** Séances dont la date est passée, ou déjà faites. */
  due: number;
  next: PlanSession | null;
  days: number[];
  longDay: number;
  /** Course principale telle qu'elle était à la création du plan. */
  mainRace: { date: string; distanceM: number; description: string | null } | null;
  /** Proposition d'allègement : douleur ou séances trop dures (ressenti), ou semaine trop peu courue. */
  adjustment: Strain | { reason: "volume"; doneM: number; plannedM: number; done: number; planned: number } | null;
};

export type PlanGoal = { id: number; race: string; raceDate: string; distanceM: number; targetTimeS: number | null };

export type PlanPage = {
  goal: PlanGoal | null;
  plan: PlanView | null;
  /** Prochaine course enregistrée (aujourd'hui compris), principale ou secondaire. */
  nextRace: { name: string; date: string; main: boolean } | null;
  /** La course principale (ou son temps visé) a changé depuis la création du plan. */
  goalChanged: boolean;
  /** Ce que donnerait un plan créé aujourd'hui. */
  draft: { startDate: string; weeks: number } | null;
};

/** Semaine trop peu courue : moins de 60 % du volume prévu, ou moins de la moitié des séances. */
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
  await requireAuth();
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

const planRange = (p: { startDate: string; weeks: number }) => ({
  start: p.startDate,
  end: addDays(p.startDate, p.weeks * 7 - 1),
});

const toDated = (startDate: string, rows: (typeof plannedSessions.$inferSelect)[]): DatedSession[] =>
  rows.map((s) => ({
    id: s.id,
    date: sessionDate(startDate, s.week, s.dayOfWeek),
    type: s.type,
    distanceM: s.targetDistanceM ?? 0,
    description: s.description,
  }));

/** Séances enregistrées du plan actif, sans les courses secondaires. */
export async function plannedBase(): Promise<{ sessions: DatedSession[]; start: string; end: string } | null> {
  await requireAuth();
  const plan = await activePlan();
  return plan && { sessions: toDated(plan.startDate, await planRows(plan.id)), ...planRange(plan) };
}

const mondayOf = (ymd: string) => weekStartOf(new Date(`${ymd}T12:00:00Z`));
const weeksBetween = (a: string, b: string) =>
  Math.round((new Date(`${b}T12:00:00Z`).getTime() - new Date(`${a}T12:00:00Z`).getTime()) / (7 * 86400000));

/** Départ et durée d'un plan créé aujourd'hui, ou null si la course est trop proche ou passée. */
function draftFor(goal: PlanGoal, today: string): { startDate: string; weeks: number } | null {
  const raceMonday = mondayOf(goal.raceDate);
  const ideal = addDays(raceMonday, -7 * (MAX_WEEKS - 1));
  const thisMonday = mondayOf(today);
  const startDate = ideal > thisMonday ? ideal : thisMonday;
  const weeks = weeksBetween(startDate, raceMonday) + 1;
  return weeks >= MIN_WEEKS ? { startDate, weeks } : null;
}

/** Identifiants des séances de récupération : négatifs, loin de ceux des courses secondaires. */
const RECOVERY_ID = -1_000_000;

/** Plan actif, courses secondaires intégrées et séances rapprochées des courses Garmin. `null` s'il n'y a pas de plan. */
export async function getPlan(): Promise<PlanView | null> {
  return loadPlan(true);
}

/** `withRaces: false` : séances telles qu'enregistrées, sans les courses secondaires. */
async function loadPlan(withRaces: boolean): Promise<PlanView | null> {
  await requireAuth();
  const { ymd: today } = parisDay(new Date());
  const plan = await activePlan();
  if (!plan) return null;

  const rows = await planRows(plan.id);
  const stored = toDated(plan.startDate, rows);
  const days = [...new Set(rows.filter((s) => s.week < plan.weeks).map((s) => s.dayOfWeek))].sort((a, b) => a - b);
  const main = stored.find((s) => s.type === "course");
  const recovery = main && days.length ? recoveryPlan(main.distanceM, days) : { weeks: 0, sessions: [] };
  const recoveryStart = addDays(plan.startDate, plan.weeks * 7);

  const [races, runs, recent] = await Promise.all([
    withRaces ? secondaryRaces() : [],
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
          lt(activities.startedAt, parisMidnight(addDays(recoveryStart, recovery.weeks * 7))),
        ),
      )
      .orderBy(asc(activities.startedAt)),
    db
      .select({ pace: activities.avgPaceSPerKm })
      .from(activities)
      .where(eq(activities.type, "footing"))
      .orderBy(desc(activities.startedAt))
      .limit(10),
  ]);

  const paces = recent.flatMap((r) => (r.pace ? [r.pace] : [])).sort((a, b) => a - b);
  const easyPace = paces.length ? paces[Math.floor(paces.length / 2)] : null;
  const dated = runs.map((r) => ({ ...r, date: parisDay(r.startedAt).ymd }));

  const everything = applyRaces(stored, races, planRange(plan));

  const recoverySessions: DatedSession[] = recovery.sessions.map(({ week, day, ...s }, i) => ({
    ...s,
    id: RECOVERY_ID - i,
    date: sessionDate(recoveryStart, week, day),
  }));

  const buildWeek = (number: number, from: DatedSession[]): PlanWeek => {
    const start = addDays(plan.startDate, (number - 1) * 7);
    const end = addDays(start, 7);
    const weekRuns = dated.filter((r) => r.date >= start && r.date < end);
    const planned = from.filter((s) => s.date >= start && s.date < end);
    const matches = matchWeek(planned, weekRuns);

    const sessions = planned.map(({ id, date, type, distanceM, description, race }): PlanSession => {
      const run = weekRuns.find((r) => r.id === matches.get(id));
      const z = (run?.hrZones ?? null) as Record<string, number> | null;
      const total = z ? Object.values(z).reduce((a, b) => a + b, 0) : 0;
      return {
        id,
        week: number,
        day: parisDay(new Date(`${date}T12:00:00Z`)).weekday,
        date,
        type,
        targetDistanceM: distanceM,
        description,
        race: race ?? null,
        state: run ? "fait" : date < today ? "manque" : "prevu",
        estimatedS: easyPace ? (distanceM / 1000) * easyPace : null,
        run: run
          ? {
              id: run.id,
              date: run.date,
              distanceM: run.distanceM,
              durationS: run.durationS,
              avgHr: run.avgHr,
              hardPct: z && total > 0 ? Math.round((((z.z4 ?? 0) + (z.z5 ?? 0)) / total) * 100) : null,
            }
          : null,
      };
    });
    return {
      number,
      start,
      plannedM: planned.reduce((a, s) => a + s.distanceM, 0),
      doneM: weekRuns.reduce((a, r) => a + r.distanceM, 0),
      sessions,
    };
  };
  const weeks = Array.from({ length: plan.weeks }, (_, i) => buildWeek(i + 1, everything));
  const recoveryWeeks = Array.from({ length: recovery.weeks }, (_, i) => buildWeek(plan.weeks + i + 1, recoverySessions));

  const current = weeks.find((w) => today >= w.start && today < addDays(w.start, 7)) ?? null;
  const all = weeks.flatMap((w) => w.sessions);
  const long = rows.find((s) => s.type === "sortie_longue");

  // Allègement, s'il reste au moins 3 semaines avant la course. Le ressenti passe en premier ; seul
  // celui noté depuis la dernière réponse compte, pour ne pas reposer la même question.
  let adjustment: PlanView["adjustment"] = null;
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
    const low = prev.doneM < prev.plannedM * LOW_VOLUME || done < planned * LOW_SESSIONS;
    if (!reviewed && planned > 0 && low) {
      adjustment = { reason: "volume", doneM: prev.doneM, plannedM: prev.plannedM, done, planned };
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
    due: all.filter((s) => s.state !== "prevu").length,
    next: [...all, ...recoveryWeeks.flatMap((w) => w.sessions)].find((s) => s.state === "prevu") ?? null,
    days,
    longDay: long?.dayOfWeek ?? 7,
    mainRace: main ? { date: main.date, distanceM: main.distanceM, description: main.description } : null,
    adjustment,
  };
}

/** Allure visée écrite dans la séance de la course (« 5:27 »), ou null. */
const targetOf = (text: string | null) => text?.match(/Allure visée : (\d+:\d\d)/)?.[1] ?? null;

export async function getPlanPage(): Promise<PlanPage> {
  await requireAuth();
  const { ymd: today } = parisDay(new Date());
  const [goal, plan, nextRace] = await Promise.all([activeGoal(), getPlan(), nextRaceFrom(today)]);
  const planned = plan?.mainRace;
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
    draft: goal ? draftFor(goal, today) : null,
  };
}

/** Plus longue course des `days` derniers jours. */
async function longestSince(today: string, days: number): Promise<number> {
  const [r] = await db
    .select({ d: max(activities.distanceM) })
    .from(activities)
    .where(gte(activities.startedAt, parisMidnight(addDays(today, -days))));
  return r?.d ?? 0;
}

/** Crée un plan jusqu'à la course et désactive l'ancien. Renvoie un message d'erreur, ou null. */
export async function createPlan(days: number[], longDay: number): Promise<string | null> {
  await requireAuth();
  const goal = await activeGoal();
  if (!goal) return "Enregistre d’abord ta course principale dans Courses.";
  const { ymd: today } = parisDay(new Date());
  const draft = draftFor(goal, today);
  if (!draft) return "La course est trop proche pour construire un plan (3 semaines minimum).";

  const sessions = generatePlan({
    weeks: draft.weeks,
    raceDay: parisDay(new Date(`${goal.raceDate}T12:00:00Z`)).weekday,
    raceDistanceM: goal.distanceM,
    targetTimeS: goal.targetTimeS,
    days,
    longDay,
    startLongM: startingLongRun(await longestSince(today, 42)),
  }).filter((s) => sessionDate(draft.startDate, s.week, s.day) >= today);

  await db.transaction(async (tx) => {
    await tx.update(trainingPlans).set({ active: false, updatedAt: new Date() }).where(eq(trainingPlans.active, true));
    const [plan] = await tx
      .insert(trainingPlans)
      .values({ goalId: goal.id, name: `Plan ${goal.race}`, startDate: draft.startDate, weeks: draft.weeks })
      .returning({ id: trainingPlans.id });
    await tx.insert(plannedSessions).values(
      sessions.map((s) => ({
        planId: plan.id,
        week: s.week,
        dayOfWeek: s.day,
        type: s.type,
        targetDistanceM: s.distanceM,
        description: s.description,
      })),
    );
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
  const [goal, longest] = await Promise.all([activeGoal(), longestSince(today, 28)]);

  await db.transaction(async (tx) => {
    if (accept) {
      // Séances à venir seulement : le passé du plan et les séances déjà faites ne bougent pas.
      const future = plan.weeks.flatMap((w) => w.sessions).filter((s) => s.date >= today && s.state === "prevu");
      const race = future.find((s) => s.type === "course");
      if (!race) return;
      const taken = new Set(
        plan.weeks.flatMap((w) => w.sessions).filter((s) => s.state !== "prevu").map((s) => `${s.week}-${s.day}`),
      );
      const plannedLong = future.find((s) => s.type === "sortie_longue")?.targetDistanceM ?? Infinity;
      const fresh = generatePlan({
        weeks: plan.weeks.length - currentWeek + 1,
        raceDay: race.day,
        raceDistanceM: race.targetDistanceM,
        targetTimeS: goal?.targetTimeS ?? null,
        days: plan.days,
        longDay: plan.longDay,
        startLongM: Math.min(startingLongRun(longest), plannedLong),
      })
        .map((s) => ({ ...s, week: s.week + currentWeek - 1 }))
        .filter((s) => sessionDate(plan.startDate, s.week, s.day) >= today && !taken.has(`${s.week}-${s.day}`));
      await tx.delete(plannedSessions).where(inArray(plannedSessions.id, future.map((s) => s.id)));
      await tx.insert(plannedSessions).values(
        fresh.map((s) => ({
          planId: plan.id,
          week: s.week,
          dayOfWeek: s.day,
          type: s.type,
          targetDistanceM: s.distanceM,
          description: s.description,
        })),
      );
    }
    // Mémorise la réponse : la proposition ne revient pas cette semaine.
    await tx
      .update(plannedSessions)
      .set({ proposedChange: { reponse: accept ? "acceptee" : "refusee" }, updatedAt: new Date() })
      .where(and(eq(plannedSessions.planId, plan.id), eq(plannedSessions.week, currentWeek)));
  });
}
