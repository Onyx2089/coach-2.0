// Vitesse habituelle en footing : elle relie la durée d'une séance à sa distance estimée. Fonctions pures.

export type PacedRun = { name: string | null; distanceM: number; paceSPerKm: number | null };

/** 8:30 /km : sans footing récent, et pour les anciens plans enregistrés en distance. */
export const DEFAULT_PACE_S = 510;
/** Derniers footings pris en compte. */
const SAMPLE = 10;
const MIN_RUN_M = 1500;

/** Séances rythmées enregistrées comme footings : « 7 x 30s/30s », « 10 x 400 m »… */
const INTERVALS = /\d+\s*[x×]\s*\d+/i;
export const isIntervals = (name: string | null) => INTERVALS.test(name ?? "");

/** Allure médiane (s/km) des derniers footings, du plus récent au plus ancien, sans fractionné ni échauffement. */
export function usualPace(runs: PacedRun[]): number {
  const paces = runs
    .filter((r) => r.paceSPerKm && r.distanceM >= MIN_RUN_M && !isIntervals(r.name))
    .slice(0, SAMPLE)
    .map((r) => r.paceSPerKm!)
    .sort((a, b) => a - b);
  return paces.length ? paces[Math.floor(paces.length / 2)] : DEFAULT_PACE_S;
}

/** Durée arrondie à 5 min. */
export const round5min = (s: number) => Math.round(s / 300) * 300;
/** Distance arrondie à 500 m. */
export const roundHalfKm = (m: number) => Math.round(m / 500) * 500;

/** Distance courue en `durationS` à cette allure, à 500 m près. */
export const estimateDistance = (durationS: number, paceSPerKm: number) => roundHalfKm((durationS / paceSPerKm) * 1000);
