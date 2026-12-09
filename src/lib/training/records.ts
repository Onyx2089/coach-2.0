// Records personnels et succès, calculés à partir des séances. Fonctions pures, rien n'est stocké.
import { addDays, dayAsDate, weekStartOf } from "../dates";
import { formatClock } from "../format";

export type RunFact = {
  id: number;
  /** Jour à Paris, AAAA-MM-JJ. */
  date: string;
  /** Heure de départ à Paris (0 à 23). */
  hour: number;
  type: string;
  distanceM: number;
  zones: Partial<Record<string, number>> | null;
  /** Distance (m) et temps (s) cumulés, tableaux parallèles ; vides sans détail Garmin. */
  d: number[];
  t: number[];
};

/**
 * Meilleur temps (s) sur `lengthM` mètres consécutifs, où qu'ils soient dans la séance. Les points sont
 * espacés de 10 à 60 m : on interpole, en calant la fenêtre sur un point au départ puis à l'arrivée.
 */
export function bestWindow(d: number[], t: number[], lengthM: number): number | null {
  const n = Math.min(d.length, t.length);
  if (n < 2 || d[n - 1] - d[0] < lengthM) return null;
  let best = Infinity;
  const timeAt = (x: number, k: number) => {
    // `k` : premier point à `x` ou après.
    if (k === 0 || d[k] === d[k - 1]) return t[k];
    return t[k - 1] + ((x - d[k - 1]) / (d[k] - d[k - 1])) * (t[k] - t[k - 1]);
  };
  for (let i = 0, j = 0; i < n; i++) {
    const end = d[i] + lengthM;
    while (j < n && d[j] < end) j++;
    if (j === n) break;
    best = Math.min(best, timeAt(end, j) - t[i]);
  }
  for (let i = 0, j = 0; i < n; i++) {
    const from = d[i] - lengthM;
    if (from < d[0]) continue;
    while (d[j] < from) j++;
    best = Math.min(best, t[i] - timeAt(from, j));
  }
  return Number.isFinite(best) && best > 0 ? best : null;
}

export type Mark = { value: number; date: string; runId: number | null };

export type Records = {
  km1: Mark | null;
  km5: Mark | null;
  km10: Mark | null;
  half: Mark | null;
  longest: Mark | null;
  /** `date` : lundi de la semaine. */
  week: Mark | null;
  /** Semaines d'affilée avec au moins une sortie ; `date` : lundi de la dernière. */
  streak: Mark | null;
  currentStreak: number;
};

const HALF_M = 21097.5;

/** `runs` : toutes les séances, de la plus ancienne à la plus récente. */
export function computeRecords(runs: RunFact[], today: string): Records {
  const fastest = (lengthM: number) =>
    runs.reduce<Mark | null>((best, r) => {
      const value = bestWindow(r.d, r.t, lengthM);
      return value !== null && (!best || value < best.value) ? { value, date: r.date, runId: r.id } : best;
    }, null);

  const weeks = new Map<string, number>();
  for (const r of runs) {
    const w = weekStartOf(dayAsDate(r.date));
    weeks.set(w, (weeks.get(w) ?? 0) + r.distanceM);
  }
  let week: Mark | null = null;
  let streak: Mark | null = null;
  let length = 0;
  let last = "";
  for (const [monday, distanceM] of weeks) {
    if (!week || distanceM > week.value) week = { value: distanceM, date: monday, runId: null };
    length = last && addDays(last, 7) === monday ? length + 1 : 1;
    last = monday;
    if (!streak || length >= streak.value) streak = { value: length, date: monday, runId: null };
  }
  // La semaine en cours ne casse pas la série tant qu'elle n'est pas finie.
  const thisWeek = weekStartOf(dayAsDate(today));
  const alive = last === thisWeek || last === addDays(thisWeek, -7);

  return {
    km1: fastest(1000),
    km5: fastest(5000),
    km10: fastest(10000),
    half: fastest(HALF_M),
    longest: runs.reduce<Mark | null>(
      (best, r) => (!best || r.distanceM > best.value ? { value: r.distanceM, date: r.date, runId: r.id } : best),
      null,
    ),
    week,
    streak,
    currentStreak: alive ? length : 0,
  };
}

/** Cumuls après chaque séance ; les succès se lisent dessus. */
type Tally = {
  totalKm: number;
  longestKm: number;
  monthKm: number;
  weekRuns: number;
  streak: number;
  races: number;
  early: number;
  night: number;
  zen: number;
  km1: number;
  km5: number;
  km10: number;
};

type BadgeDef = { code: string; name: string; text: string; key: keyof Tally; target: number; unit: string; time?: boolean };

const BADGES: BadgeDef[] = [
  { code: "5K", name: "Cinq", text: "Une sortie de 5 km", key: "longestKm", target: 5, unit: "km" },
  { code: "10K", name: "Dix", text: "Une sortie de 10 km", key: "longestKm", target: 10, unit: "km" },
  { code: "15K", name: "Quinze", text: "Une sortie de 15 km", key: "longestKm", target: 15, unit: "km" },
  { code: "21K", name: "Semi-finisher", text: "Une sortie de 21 km", key: "longestKm", target: 21, unit: "km" },
  { code: "50", name: "Mise en jambes", text: "50 km au total", key: "totalKm", target: 50, unit: "km" },
  { code: "100", name: "Trois chiffres", text: "100 km au total", key: "totalKm", target: 100, unit: "km" },
  { code: "250", name: "Voyageur", text: "250 km au total", key: "totalKm", target: 250, unit: "km" },
  { code: "500", name: "Grand voyageur", text: "500 km au total", key: "totalKm", target: 500, unit: "km" },
  { code: "1000", name: "Millénaire", text: "1 000 km au total", key: "totalKm", target: 1000, unit: "km" },
  { code: "MOIS", name: "Centurion", text: "100 km en un mois", key: "monthKm", target: 100, unit: "km" },
  { code: "3×", name: "Bien rempli", text: "3 sorties dans une semaine", key: "weekRuns", target: 3, unit: "sorties" },
  { code: "4S", name: "Régulier", text: "4 semaines d’affilée", key: "streak", target: 4, unit: "semaines" },
  { code: "12S", name: "Machine", text: "12 semaines d’affilée", key: "streak", target: 12, unit: "semaines" },
  { code: "GO", name: "Dossard", text: "Courir une course", key: "races", target: 1, unit: "course" },
  { code: "Z2", name: "Zen en zone 2", text: "5 footings à 80 % en zone 1 ou 2", key: "zen", target: 5, unit: "footings" },
  { code: "AM", name: "Lève-tôt", text: "5 sorties avant 8 h", key: "early", target: 5, unit: "sorties" },
  { code: "PM", name: "Noctambule", text: "5 sorties après 21 h", key: "night", target: 5, unit: "sorties" },
  { code: "5:00", name: "Éclair", text: "1 km en 5 min", key: "km1", target: 300, unit: "", time: true },
  { code: "30’", name: "Sous la demi-heure", text: "5 km en 30 min", key: "km5", target: 1800, unit: "", time: true },
  { code: "1H", name: "Sous l’heure", text: "10 km en 1 h", key: "km10", target: 3600, unit: "", time: true },
];

export type Badge = {
  code: string;
  name: string;
  text: string;
  /** 0 à 1 ; vaut 1 seulement si le succès est débloqué. */
  progress: number;
  /** Où on en est : « 182 / 250 km ». */
  status: string;
  unlocked: { date: string; runId: number } | null;
};

const EASY_SHARE = 0.8;
const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
/** Arrondi vers le bas : « 10 / 10 km » ne doit pas s'afficher avant l'heure. */
const floor1 = (x: number) => nf.format(Math.floor(x * 10) / 10);

const isZen = (r: RunFact) => {
  if (r.type !== "footing" || !r.zones) return false;
  const total = Object.values(r.zones).reduce<number>((a, b) => a + (b ?? 0), 0);
  return total > 0 && ((r.zones.z1 ?? 0) + (r.zones.z2 ?? 0)) / total >= EASY_SHARE;
};

/** `runs` : toutes les séances, de la plus ancienne à la plus récente. */
export function computeBadges(runs: RunFact[]): Badge[] {
  const tally: Tally = {
    totalKm: 0, longestKm: 0, monthKm: 0, weekRuns: 0, streak: 0, races: 0, early: 0, night: 0, zen: 0,
    km1: Infinity, km5: Infinity, km10: Infinity,
  };
  const months = new Map<string, number>();
  const weeks = new Map<string, number>();
  const unlocked = new Map<string, { date: string; runId: number }>();
  const reached = (b: BadgeDef) => (b.time ? tally[b.key] <= b.target : tally[b.key] >= b.target);
  let streak = 0;
  let lastWeek = "";

  for (const r of runs) {
    const km = r.distanceM / 1000;
    const month = r.date.slice(0, 7);
    const week = weekStartOf(dayAsDate(r.date));
    months.set(month, (months.get(month) ?? 0) + km);
    weeks.set(week, (weeks.get(week) ?? 0) + 1);
    if (week !== lastWeek) streak = lastWeek && addDays(lastWeek, 7) === week ? streak + 1 : 1;
    lastWeek = week;

    tally.totalKm += km;
    tally.longestKm = Math.max(tally.longestKm, km);
    tally.monthKm = Math.max(tally.monthKm, months.get(month)!);
    tally.weekRuns = Math.max(tally.weekRuns, weeks.get(week)!);
    tally.streak = Math.max(tally.streak, streak);
    if (r.type === "course") tally.races += 1;
    if (r.hour >= 4 && r.hour < 8) tally.early += 1;
    if (r.hour >= 21 || r.hour < 4) tally.night += 1;
    if (isZen(r)) tally.zen += 1;
    tally.km1 = Math.min(tally.km1, bestWindow(r.d, r.t, 1000) ?? Infinity);
    tally.km5 = Math.min(tally.km5, bestWindow(r.d, r.t, 5000) ?? Infinity);
    tally.km10 = Math.min(tally.km10, bestWindow(r.d, r.t, 10000) ?? Infinity);

    for (const b of BADGES) if (!unlocked.has(b.code) && reached(b)) unlocked.set(b.code, { date: r.date, runId: r.id });
  }

  return BADGES.map((b) => {
    const value = tally[b.key];
    const got = unlocked.get(b.code) ?? null;
    // Temps : 0 % à une fois et demie l'objectif, 100 % à l'objectif.
    const raw = b.time ? (Number.isFinite(value) ? 1 - (value - b.target) / (b.target / 2) : 0) : value / b.target;
    const status = b.time
      ? Number.isFinite(value)
        ? `Ton meilleur : ${formatClock(value)}`
        : "Distance pas encore courue"
      : `${floor1(value)} / ${nf.format(b.target)} ${b.unit}`;
    return { code: b.code, name: b.name, text: b.text, progress: got ? 1 : Math.min(0.99, Math.max(0, raw)), status, unlocked: got };
  });
}
