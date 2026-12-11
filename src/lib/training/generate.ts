// Génération du plan d'entraînement. Fonctions pures : ni base, ni horloge.
//
// Les séances sont prévues en durée ; seule la course est en distance.
//
// Principes : la sortie longue pilote le volume (+12 min 30 par semaine au plus), une semaine
// allégée toutes les 4 semaines, uniquement de l'endurance facile dans le premier tiers, puis
// une seule séance rythmée par semaine, et un affûtage avant la course.

import { formatPace } from "../format";
import { round5min } from "./pace";

export type SessionType = "footing" | "fractionne" | "sortie_longue" | "course";

export type GeneratedSession = {
  /** 1 = première semaine du plan. */
  week: number;
  /** 1 = lundi … 7 = dimanche. */
  day: number;
  type: SessionType;
  /** Durée prévue (s) ; null pour la course. */
  durationS: number | null;
  /** Distance de la course ; null pour un entraînement. */
  distanceM: number | null;
  description: string;
};

export type PlanInput = {
  /** Nombre de semaines, semaine de la course comprise. */
  weeks: number;
  raceDay: number;
  raceDistanceM: number;
  targetTimeS: number | null;
  /** Jours de course choisis (2 à 5), jour de la sortie longue compris. */
  days: number[];
  longDay: number;
  /** Première sortie longue, voir `startingLongRun`. */
  startLongS: number;
};

/** Le semi demande ~12 semaines ; deux de plus adoucissent la montée en distance. */
export const MAX_WEEKS = 14;
export const MIN_WEEKS = 3;
const MIN = 60;
const MAX_STEP_S = 750;

/** Durée de la plus longue sortie du plan selon la course visée (inutile de courir la distance à l'entraînement). */
function peakLongRun(raceDistanceM: number): number {
  if (raceDistanceM <= 5000) return 65 * MIN;
  if (raceDistanceM <= 10000) return 100 * MIN;
  if (raceDistanceM <= 21200) return 135 * MIN;
  return 180 * MIN;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Première sortie longue : en dessous de la plus longue sortie récente, pour repartir sans risque. */
export function startingLongRun(longestRecentS: number): number {
  return round5min(clamp(longestRecentS * 0.7, 35 * MIN, 120 * MIN));
}

/** Semaines de préparation (hors affûtage et course). */
function buildWeeks(weeks: number, raceDistanceM: number): number {
  return weeks - (raceDistanceM > 10000 ? 2 : 1);
}

/** Durée de la sortie longue de chaque semaine ; la semaine de la course n'en a pas. */
function longRuns(input: PlanInput): { durationS: number; light: boolean }[] {
  const build = buildWeeks(input.weeks, input.raceDistanceM);
  const isLight = (w: number) => w % 4 === 0 && w < build;
  const steps = Array.from({ length: build }, (_, i) => i + 1).filter((w) => !isLight(w)).length - 1;
  const cap = peakLongRun(input.raceDistanceM);
  const start = Math.min(input.startLongS, cap);
  const peak = Math.min(cap, start + MAX_STEP_S * steps);

  const out: { durationS: number; light: boolean }[] = [];
  let k = 0;
  let last = start;
  for (let w = 1; w < input.weeks; w++) {
    if (w > build) {
      out.push({ durationS: round5min(peak * 0.6), light: true });
    } else if (isLight(w)) {
      out.push({ durationS: round5min(last * 0.7), light: true });
    } else {
      last = steps > 0 ? start + ((peak - start) * k) / steps : start;
      k += 1;
      out.push({ durationS: round5min(last), light: false });
    }
  }
  return out;
}

/** « Allure visée : 5:00 /km. », précédé d'une espace ; vide sans temps visé. */
export function paceHint(targetTimeS: number | null, distanceM: number): string {
  return targetTimeS ? ` Allure visée : ${formatPace(targetTimeS / (distanceM / 1000))} /km.` : "";
}

/** Séances rythmées, de la plus facile à la plus dure. Les deux dernières, à l'allure de la course, ne servent que si un temps est visé. */
export const QUALITY = [
  { durationS: 45 * MIN, text: "15 min faciles, 3 × 5 min à allure soutenue (2 min de trot entre chaque), puis retour au calme." },
  { durationS: 50 * MIN, text: "15 min faciles, 4 × 5 min à allure soutenue (2 min de trot entre chaque), puis retour au calme." },
  { durationS: 55 * MIN, text: "15 min faciles, 3 × 8 min à allure soutenue (2 min 30 de trot entre chaque), puis retour au calme." },
  { durationS: 55 * MIN, text: "15 min faciles, 2 × 12 min à l’allure de la course (3 min de trot entre les deux), puis retour au calme." },
  { durationS: 60 * MIN, text: "15 min faciles, 2 × 15 min à l’allure de la course (3 min de trot entre les deux), puis retour au calme." },
];

export const EASY = "Zone 2, allure où tu peux parler. Si ta fréquence monte, ralentis ou marche un peu.";
export const LONG = "Tout en zone 2, départ très tranquille. Seule la durée compte, pas l’allure.";

export const LIGHT = "Semaine allégée : c’est là que le corps assimile.";

/** Durée d'un footing : plus il y a de séances, plus chacune est courte par rapport à la sortie longue. */
export function easyDuration(longS: number, others: number): number {
  const ratio = { 1: 0.6, 2: 0.5, 3: 0.42, 4: 0.36 }[others] ?? 0.5;
  return round5min(clamp(longS * ratio, 30 * MIN, 70 * MIN));
}

/** Écart en jours entre deux jours de la semaine, en tenant compte du passage au lundi. */
const gap = (a: number, b: number) => Math.min((a - b + 7) % 7, (b - a + 7) % 7);

/** Jour le plus loin possible de la sortie longue, pour la séance rythmée. */
export const farthestDay = (others: number[], longDay: number) =>
  others.reduce((best, d) => (gap(d, longDay) > gap(best, longDay) ? d : best));

export function generatePlan(input: PlanInput): GeneratedSession[] {
  const { weeks, raceDay, raceDistanceM, targetTimeS, longDay } = input;
  const others = input.days.filter((d) => d !== longDay).sort((a, b) => a - b);
  const longs = longRuns(input);
  const build = buildWeeks(weeks, raceDistanceM);
  const base = Math.ceil(weeks / 3);
  const qualityDay = others.length >= 2 ? farthestDay(others, longDay) : null;
  const hint = paceHint(targetTimeS, raceDistanceM);
  const qualities = targetTimeS ? QUALITY : QUALITY.slice(0, 3);

  const out: GeneratedSession[] = [];
  let q = 0;
  longs.forEach(({ durationS, light }, i) => {
    const week = i + 1;
    const easyS = easyDuration(durationS, others.length);
    const quality = week > base && !light && week <= build;
    for (const day of others) {
      if (quality && day === qualityDay) {
        const s = qualities[Math.min(q, qualities.length - 1)];
        const atRacePace = s.text.includes("allure de la course");
        out.push({ week, day, type: "fractionne", durationS: s.durationS, distanceM: null, description: s.text + (atRacePace ? hint : "") });
        q += 1;
      } else {
        out.push({ week, day, type: "footing", durationS: easyS, distanceM: null, description: EASY });
      }
    }
    out.push({
      week,
      day: longDay,
      type: "sortie_longue",
      durationS,
      distanceM: null,
      description: light ? `${LONG} ${LIGHT}` : LONG,
    });
  });

  // Semaine de la course : deux footings courts au plus. La séance de la veille est ajoutée à la lecture (races.ts).
  const before = input.days.filter((d) => d <= raceDay - 2).sort((a, b) => a - b).slice(-2);
  before.forEach((day, i) => {
    const last = i === before.length - 1;
    out.push({
      week: weeks,
      day,
      type: "footing",
      durationS: (last ? 25 : 35) * MIN,
      distanceM: null,
      description: last ? "Très facile, avec 4 accélérations de 20 s pour rester en jambes." : EASY,
    });
  });
  out.push({
    week: weeks,
    day: raceDay,
    type: "course",
    durationS: null,
    distanceM: raceDistanceM,
    description: `Jour J. Pars plus lentement que tu n’en as envie, surtout sur les premiers kilomètres.${hint}`,
  });
  return out;
}

/**
 * Récupération après la course principale, en semaines pleines à partir du lundi suivant
 * (`week` 1 = première semaine de récupération) : 2 semaines, 4 après un marathon. Sans séance = repos.
 */
export function recoveryPlan(raceDistanceM: number, days: number[]): { weeks: number; sessions: GeneratedSession[] } {
  const sorted = [...days].sort((a, b) => a - b);
  // Séances par semaine : "repos", "reprise" (deux footings courts) ou "facile" (jours habituels).
  const shape =
    raceDistanceM <= 12000
      ? (["reprise", "facile"] as const)
      : raceDistanceM <= 21200
        ? (["repos", "reprise"] as const)
        : (["repos", "repos", "reprise", "facile"] as const);
  const sessions = shape.flatMap((kind, i): GeneratedSession[] => {
    if (kind === "repos") return [];
    const first = kind === "reprise";
    const picked = first ? [...new Set([sorted[0], sorted[sorted.length - 1]])] : sorted;
    return picked.map((day) => ({
      week: i + 1,
      day,
      type: "footing",
      durationS: (first ? 35 : 45) * MIN,
      distanceM: null,
      description: first
        ? "Reprise très lente, en zone 2. Si tu as encore mal quelque part, attends quelques jours de plus."
        : "Zone 2, sans regarder l’allure. Toujours pas de fractionné.",
    }));
  });
  return { weeks: shape.length, sessions };
}
