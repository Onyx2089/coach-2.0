// Mise en forme des valeurs de course (unités brutes en base : mètres, secondes).

const nf1 = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** 7200 → « 7,2 km » */
export function formatKm(meters: number): string {
  return `${nf1.format(meters / 1000)} km`;
}

/** 342 → « 5:42 » (min:s par km) */
export function formatPace(secondsPerKm: number): string {
  const total = Math.round(secondsPerKm);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** 2520 → « 42 min », 4800 → « 1 h 20 » */
export function formatDuration(seconds: number): string {
  const totalMin = Math.round(seconds / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} min`;
  return `${h} h ${String(m).padStart(2, "0")}`;
}

/** 11100 → « 3H05 » (format compact des KPI) */
export function formatDurationCompact(seconds: number): string {
  const totalMin = Math.round(seconds / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}H${String(m).padStart(2, "0")}`;
}

const dayFmt = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "2-digit",
  timeZone: "Europe/Paris",
});

/** Date → « MAR. 01 » */
export function formatDay(date: Date): string {
  return dayFmt.format(date).toUpperCase();
}

/** Chrono : 292 → « 4:52 », 4051 → « 1:07:31 ». Arrondi à la seconde supérieure, comme un temps officiel. */
export function formatClock(seconds: number): string {
  const total = Math.ceil(seconds - 1e-6);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
