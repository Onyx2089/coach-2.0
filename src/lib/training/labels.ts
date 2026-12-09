import { dayAsDate } from "../dates";

export const SESSION_LABELS = {
  footing: "Footing",
  fractionne: "Fractionné",
  sortie_longue: "Sortie longue",
  course: "Course",
  autre: "Séance",
} as const;

const fmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" });

/** « 2026-12-22 » → « Mar. 22.12 » */
export function sessionDay(ymd: string): string {
  const s = fmt.format(dayAsDate(ymd)).replace("/", ".");
  return s[0].toUpperCase() + s.slice(1);
}
