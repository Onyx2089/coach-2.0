// Départ et durée d'un plan, selon la date de la course et le jour où l'on veut commencer. Fonctions pures.
import { addDays, dayAsDate, parisDay, weekStartOf } from "../dates";
import { MAX_WEEKS, MIN_WEEKS } from "./generate";

const mondayOf = (ymd: string) => weekStartOf(dayAsDate(ymd));
const weekday = (ymd: string) => parisDay(dayAsDate(ymd)).weekday;

export type PlanDraft = {
  /** Lundi de la première semaine. */
  startDate: string;
  weeks: number;
  /** Jour de la première séance. */
  firstDay: string;
};

/**
 * Plan commençant au plus tôt le jour `from`, ou null si la course est trop proche. Si la course est
 * loin, il commence plus tard (`MAX_WEEKS`) ; s'il ne reste aucun jour de course dans la semaine, le
 * lundi suivant.
 */
export function draftPlan(raceDate: string, from: string, days: number[]): PlanDraft | null {
  if (days.length === 0) return null;
  const raceMonday = mondayOf(raceDate);
  const ideal = idealStart(raceDate);
  let first = from > ideal ? from : ideal;
  while (!days.includes(weekday(first))) first = addDays(first, 1);
  const startDate = mondayOf(first);
  const weeks = Math.round((dayAsDate(raceMonday).getTime() - dayAsDate(startDate).getTime()) / (7 * 86400000)) + 1;
  return weeks >= MIN_WEEKS ? { startDate, weeks, firstDay: first } : null;
}

/**
 * Semaines à ajouter devant un nouveau plan pour y garder la semaine en cours (`monday`) : 0 s'il
 * commence cette semaine, 1 s'il commence la suivante, null s'il commence plus tard.
 */
export function weeksToCurrent(startDate: string, monday: string): 0 | 1 | null {
  if (startDate === monday) return 0;
  return startDate === addDays(monday, 7) ? 1 : null;
}

/** Lundi où un plan complet commence, au plus tôt, pour cette course. */
export const idealStart = (raceDate: string) => addDays(mondayOf(raceDate), -7 * (MAX_WEEKS - 1));

/** Dernier jour où commencer un plan pour cette course. */
export const latestStart = (raceDate: string) => addDays(mondayOf(raceDate), -7 * (MIN_WEEKS - 1) + 6);
