// Rapproche les séances prévues des courses Garmin. Fonctions pures.
import { addDays } from "../dates";

/** `durationS` : durée prévue, ou null pour une course (comparée en distance). */
export type MatchSession = { id: number; date: string; distanceM: number; durationS: number | null };
export type MatchRun = { id: number; date: string; distanceM: number; durationS: number };

/** Une course faite un autre jour ne compte que si elle couvre au moins cette part de la durée prévue. */
const MIN_SHARE = 0.6;

const longEnough = (s: MatchSession, r: MatchRun) =>
  s.durationS === null ? r.distanceM >= s.distanceM * MIN_SHARE : r.durationS >= s.durationS * MIN_SHARE;

const daysBetween = (a: string, b: string) =>
  Math.abs(new Date(`${a}T12:00:00Z`).getTime() - new Date(`${b}T12:00:00Z`).getTime()) / 86400000;

/**
 * Associe au plus une course à chaque séance d'une même semaine (lundi → dimanche) :
 * d'abord le même jour, puis la séance la plus proche (une séance décalée compte quand même).
 */
export function matchWeek(sessions: MatchSession[], runs: MatchRun[]): Map<number, number> {
  const result = new Map<number, number>();
  const used = new Set<number>();
  const free = [...runs].sort((a, b) => b.distanceM - a.distanceM);

  for (const s of sessions) {
    const run = free.find((r) => r.date === s.date && !used.has(r.id));
    if (run) {
      result.set(s.id, run.id);
      used.add(run.id);
    }
  }

  const pairs = sessions
    .filter((s) => !result.has(s.id))
    .flatMap((s) =>
      free
        .filter((r) => !used.has(r.id) && longEnough(s, r))
        .map((r) => ({ s, r, d: daysBetween(s.date, r.date) })),
    )
    .sort((a, b) => a.d - b.d || a.s.date.localeCompare(b.s.date));
  for (const { s, r } of pairs) {
    if (result.has(s.id) || used.has(r.id)) continue;
    result.set(s.id, r.id);
    used.add(r.id);
  }
  return result;
}

/** `attente` : journée finie, mais Garmin pas encore synchronisé depuis. */
export type SessionState = "fait" | "prevu" | "attente" | "manque";

/**
 * Une séance sans course n'est manquée que si une synchro a eu lieu après la fin de sa journée.
 * `syncedOn` : jour de la dernière synchro, ou null s'il n'y en a jamais eu.
 */
export function sessionState(date: string, hasRun: boolean, today: string, syncedOn: string | null): SessionState {
  if (hasRun) return "fait";
  if (date >= today) return "prevu";
  return syncedOn !== null && syncedOn <= date ? "attente" : "manque";
}

/** Date d'une séance à partir du lundi de départ du plan. */
export function sessionDate(startDate: string, week: number, day: number): string {
  return addDays(startDate, (week - 1) * 7 + day - 1);
}
