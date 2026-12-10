import { dayAsDate } from "../dates";
import { formatDuration, formatKm } from "../format";

export const SESSION_LABELS = {
  footing: "Footing",
  fractionne: "Fractionné",
  sortie_longue: "Sortie longue",
  course: "Course",
  autre: "Séance",
} as const;

/** Ce qui est demandé : « 45 min » pour un entraînement, « 10,0 km » pour une course (`durationS` null). */
export const sessionSize = (durationS: number | null, distanceM: number) =>
  durationS === null ? formatKm(distanceM) : formatDuration(durationS);

const fmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" });

/** « 2026-12-22 » → « Mar. 22.12 » */
export function sessionDay(ymd: string): string {
  const s = fmt.format(dayAsDate(ymd)).replace("/", ".");
  return s[0].toUpperCase() + s.slice(1);
}
