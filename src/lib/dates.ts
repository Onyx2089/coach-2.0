// Semaines du lundi au dimanche, en heure de Paris.

const TZ = "Europe/Paris";
const partsFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  weekday: "short",
});
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Date « calendaire » YYYY-MM-DD à Paris et jour de la semaine (1 = lundi … 7 = dimanche). */
export function parisDay(date: Date): { ymd: string; weekday: number } {
  const p = Object.fromEntries(partsFmt.formatToParts(date).map((x) => [x.type, x.value]));
  return { ymd: `${p.year}-${p.month}-${p.day}`, weekday: WEEKDAYS.indexOf(p.weekday) + 1 };
}

/** Ajoute n jours à une date YYYY-MM-DD. */
export function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Lundi (YYYY-MM-DD) de la semaine qui contient `date`, à Paris. */
export function weekStartOf(date: Date): string {
  const { ymd, weekday } = parisDay(date);
  return addDays(ymd, -(weekday - 1));
}

/** Instant UTC du début d'un jour parisien (gère l'heure d'été). */
export function parisMidnight(ymd: string): Date {
  const guess = new Date(`${ymd}T00:00:00Z`);
  // Décalage de Paris à cet instant (+1 h ou +2 h).
  const offsetMin =
    (new Date(guess.toLocaleString("en-US", { timeZone: TZ })).getTime() -
      new Date(guess.toLocaleString("en-US", { timeZone: "UTC" })).getTime()) /
    60000;
  return new Date(guess.getTime() - offsetMin * 60000);
}

/** Numéro de semaine ISO d'un lundi YYYY-MM-DD. */
export function isoWeek(mondayYmd: string): number {
  const thursday = new Date(`${addDays(mondayYmd, 3)}T12:00:00Z`);
  const jan1 = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1, 12));
  return Math.floor((thursday.getTime() - jan1.getTime()) / 86400000 / 7) + 1;
}

/** Date affichable (midi UTC) pour un jour YYYY-MM-DD : sans risque de décalage de jour. */
export function dayAsDate(ymd: string): Date {
  return new Date(`${ymd}T12:00:00Z`);
}

/** Vrai jour du calendrier au format YYYY-MM-DD (refuse « 2027-02-30 »). */
export function isDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}
