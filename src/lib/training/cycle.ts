// Plan de progression, sans course principale : un cycle de 8 semaines selon un but. Fonctions pures.
//
// Deux blocs de 3 semaines, chacun suivi d'une semaine allégée, et le même test de 5 km au début et à
// la fin pour mesurer les progrès.
import { addDays, dayAsDate, parisDay, weekStartOf } from "../dates";
import type { PlanDraft } from "./draft";
import { EASY, LONG, LIGHT, easyDuration, farthestDay, QUALITY, type GeneratedSession } from "./generate";
import { round5min } from "./pace";

export const CYCLE_WEEKS = 8;
const MIN = 60;

export const AIMS = [
  { key: "endurance", label: "Courir plus longtemps", hint: "Ta sortie longue augmente doucement, le reste est facile." },
  { key: "vitesse", label: "Courir plus vite", hint: "Une séance de fractionné par semaine, sortie longue stable." },
  { key: "forme", label: "Garder la forme", hint: "Durées stables, un peu de rythme une semaine sur deux." },
] as const;
export type Aim = (typeof AIMS)[number]["key"];

/** Nom enregistré d'un plan de progression : c'est lui qui le distingue d'un plan de course. */
export const cycleName = (aim: Aim) => `Progression : ${AIMS.find((a) => a.key === aim)!.label}`;
export const aimOf = (planName: string): Aim | null => AIMS.find((a) => cycleName(a.key) === planName)?.key ?? null;

/** Début de la description d'un test : il le distingue des autres séances rythmées. */
const TEST = "Test de 5 km";
export const isTest = (description: string | null | undefined) => description?.startsWith(TEST) ?? false;
const testSession = (last: boolean, optional: boolean) => ({
  durationS: 50 * MIN,
  text:
    `${TEST}${optional ? ", facultatif" : ""} : 15 min faciles, puis 5 km le plus vite possible sans t’arrêter, à un rythme que tu peux tenir jusqu’au bout, et 5 à 10 min de trot. ` +
    (last ? "Cours-le sur le même parcours que le premier pour comparer." : "Choisis un parcours plat, facile à refaire à la fin du plan."),
});

const FAST = "vite mais sans sprinter, au même rythme du début à la fin";
/** Fractionné du but « vitesse » : on alterne répétitions rapides et allure soutenue. */
const SPEED = [
  { durationS: 45 * MIN, text: `15 min faciles, 10 × 1 min ${FAST} (1 min de trot entre chaque), puis retour au calme.` },
  QUALITY[0],
  { durationS: 50 * MIN, text: `15 min faciles, 8 × 2 min ${FAST} (1 min 30 de trot entre chaque), puis retour au calme.` },
  QUALITY[1],
  { durationS: 55 * MIN, text: `15 min faciles, 6 × 3 min ${FAST} (2 min de trot entre chaque), puis retour au calme.` },
];

/** Sortie longue : hausse par semaine et plafond, selon le but. */
const LONG_RUN: Record<Aim, { stepS: number; maxS: number }> = {
  endurance: { stepS: 10 * MIN, maxS: 135 * MIN },
  vitesse: { stepS: 0, maxS: 90 * MIN },
  forme: { stepS: 0, maxS: 75 * MIN },
};

const isLight = (week: number) => week % 4 === 0;

export type CycleInput = {
  aim: Aim;
  /** Jours de course choisis (2 à 5), jour de la sortie longue compris. */
  days: number[];
  longDay: number;
  /** Première sortie longue, voir `startingLongRun`. */
  startLongS: number;
  /** Premier jour couru de la semaine 1 (1 = lundi) : le premier test passe en semaine 2 si son jour est passé. */
  firstDay?: number;
  /** Semaine où repartir après un allègement : la hausse recommence là, sans séance rapide ni test avant 2 semaines. */
  fromWeek?: number;
};

export function generateCycle({ aim, days, longDay, startLongS, firstDay = 1, fromWeek }: CycleInput): GeneratedSession[] {
  const others = days.filter((d) => d !== longDay).sort((a, b) => a - b);
  const qualityDay = farthestDay(others, longDay);
  const { stepS, maxS } = LONG_RUN[aim];
  const start = fromWeek ?? 1;
  // Première semaine où une séance rapide est possible. Allégé dès le début : le premier test est repoussé.
  const fastFrom = fromWeek ? fromWeek + 2 : 1;
  const firstTest = start > 1 ? null : fromWeek ? fastFrom : qualityDay >= firstDay ? 1 : 2;

  const out: GeneratedSession[] = [];
  let longS = Math.min(startLongS, maxS);
  let speed = 0;
  for (let week = start; week <= CYCLE_WEEKS; week++) {
    const light = isLight(week);
    if (!light && week > start) longS = Math.min(maxS, longS + stepS);
    const durationS = round5min(light ? longS * 0.7 : longS);

    let quality: { durationS: number; text: string } | null = null;
    if (week < fastFrom) quality = null;
    else if (week === firstTest || week === CYCLE_WEEKS) quality = testSession(week === CYCLE_WEEKS, aim === "forme");
    else if (week > 1 && !light && aim === "vitesse") quality = SPEED[Math.min(speed++, SPEED.length - 1)];
    else if (week > 1 && week % 2 === 1 && aim === "forme") quality = QUALITY[0];

    for (const day of others) {
      out.push(
        quality && day === qualityDay
          ? { week, day, type: "fractionne", durationS: quality.durationS, distanceM: null, description: quality.text }
          : { week, day, type: "footing", durationS: easyDuration(durationS, others.length), distanceM: null, description: EASY },
      );
    }
    out.push({ week, day: longDay, type: "sortie_longue", durationS, distanceM: null, description: light ? `${LONG} ${LIGHT}` : LONG });
  }
  return out;
}

/** Cycle commençant au plus tôt le jour `from`, ou null sans jour de course. */
export function draftCycle(from: string, days: number[]): PlanDraft | null {
  if (days.length === 0) return null;
  let first = from;
  while (!days.includes(parisDay(dayAsDate(first)).weekday)) first = addDays(first, 1);
  return { startDate: weekStartOf(dayAsDate(first)), weeks: CYCLE_WEEKS, firstDay: first };
}
