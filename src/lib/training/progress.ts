// Progression : estimations de temps, comparaison de mois, montée vers la course. Fonctions pures.
import { addDays } from "../dates";
import { predictTime, type Range } from "./zones";

export type ProgressRun = {
  id: number;
  /** AAAA-MM-JJ, à Paris. */
  date: string;
  distanceM: number;
  durationS: number;
  /** Allure moyenne donnée par la montre (s/km). */
  avgPaceSPerKm: number | null;
  avgHr: number | null;
  vo2max: number | null;
};

export type TrendPoint = { date: string; value: number };

/** Part de la fréquence maximale, et distance, à partir desquelles une séance sert à estimer un temps. */
const SUSTAINED_HR = 0.9;
const SUSTAINED_M = 4500;

export const isSustained = (r: { avgHr: number | null; distanceM: number; durationS: number }, maxHr: number | null) =>
  Boolean(maxHr && r.avgHr && r.avgHr >= maxHr * SUSTAINED_HR && r.distanceM >= SUSTAINED_M && r.durationS > 0);

export const ESTIMATES = [
  { label: "5 km", distanceM: 5000 },
  { label: "10 km", distanceM: 10000 },
  { label: "Semi", distanceM: 21097.5 },
] as const;

/** Temps probables aujourd'hui, d'après les efforts soutenus récents. */
export function currentEstimates(efforts: { distanceM: number; durationS: number }[]): { label: string; time: Range | null }[] {
  return ESTIMATES.map((e) => ({ label: e.label, time: predictTime(efforts, e.distanceM) }));
}

/** Temps équivalent sur une distance pour chaque effort soutenu, dans l'ordre. */
export function estimateHistory(runs: ProgressRun[], maxHr: number | null, distanceM: number): TrendPoint[] {
  return runs
    .filter((r) => isSustained(r, maxHr))
    .flatMap((r) => {
      const t = predictTime([r], distanceM);
      return t ? [{ date: r.date, value: t.from }] : [];
    });
}

export type MonthTotals = { distanceM: number; runs: number; durationS: number; paceSPerKm: number | null };

function totals(runs: ProgressRun[]): MonthTotals {
  const distanceM = runs.reduce((a, r) => a + r.distanceM, 0);
  const durationS = runs.reduce((a, r) => a + r.durationS, 0);
  // Moyenne des allures de la montre, pondérée par la distance : les mêmes valeurs que dans l'Historique.
  const paced = runs.filter((r) => r.avgPaceSPerKm !== null && r.distanceM > 0);
  const pacedM = paced.reduce((a, r) => a + r.distanceM, 0);
  const paceSPerKm = pacedM > 0 ? paced.reduce((a, r) => a + r.avgPaceSPerKm! * r.distanceM, 0) / pacedM : null;
  return { distanceM, durationS, runs: runs.length, paceSPerKm };
}

export type MonthComparison = {
  /** Premier et dernier jour comparés, pour chaque mois. */
  current: MonthTotals & { from: string; to: string };
  previous: MonthTotals & { from: string; to: string };
  /** Mois précédent en entier. */
  previousFull: MonthTotals;
};

/** Mois en cours contre le mois précédent, arrêtés au même jour pour que la comparaison soit juste. */
export function compareMonths(runs: ProgressRun[], today: string): MonthComparison {
  const from = `${today.slice(0, 7)}-01`;
  const prevEnd = addDays(from, -1);
  const prevFrom = `${prevEnd.slice(0, 7)}-01`;
  const sameDay = `${prevEnd.slice(0, 7)}-${today.slice(8)}`;
  const prevTo = sameDay < prevEnd ? sameDay : prevEnd;
  const between = (a: string, b: string) => runs.filter((r) => r.date >= a && r.date <= b);
  return {
    current: { ...totals(between(from, today)), from, to: today },
    previous: { ...totals(between(prevFrom, prevTo)), from: prevFrom, to: prevTo },
    previousFull: totals(between(prevFrom, prevEnd)),
  };
}

export type RoadWeek = {
  start: string;
  /** Plus longue séance prévue (distance estimée pour un entraînement), et plus longue sortie courue. */
  plannedM: number;
  /** Durée prévue (s) ; null pour une course ou une semaine de repos. */
  plannedS: number | null;
  doneM: number;
  doneS: number;
  kind: "entrainement" | "course" | "objectif";
  /** Nom de la course, s'il y en a une cette semaine. */
  race: string | null;
};

type PlannedWeek = {
  start: string;
  sessions: { type: string; targetDurationS: number | null; targetDistanceM: number; race?: { name: string } | null }[];
};

/** Plus longue distance de chaque semaine du plan, prévue et courue. */
export function roadToRace(weeks: PlannedWeek[], runs: ProgressRun[], goalName: string): RoadWeek[] {
  return weeks.map((w) => {
    const end = addDays(w.start, 7);
    const longest = w.sessions.reduce<PlannedWeek["sessions"][number] | null>(
      (a, s) => (!a || s.targetDistanceM > a.targetDistanceM ? s : a),
      null,
    );
    const done = runs
      .filter((r) => r.date >= w.start && r.date < end)
      .reduce<ProgressRun | null>((a, r) => (!a || r.distanceM > a.distanceM ? r : a), null);
    const isGoal = longest?.type === "course" && !longest.race;
    return {
      start: w.start,
      plannedM: longest?.targetDistanceM ?? 0,
      plannedS: longest?.targetDurationS ?? null,
      doneM: done?.distanceM ?? 0,
      doneS: done?.durationS ?? 0,
      kind: isGoal ? "objectif" : longest?.race ? "course" : "entrainement",
      race: isGoal ? goalName : (longest?.race?.name ?? null),
    };
  });
}
