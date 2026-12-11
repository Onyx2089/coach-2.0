// Records personnels et succès, calculés à partir des séances. Fonctions pures, rien n'est stocké.
import { addDays, dayAsDate, parisDay, weekStartOf } from "../dates";
import { formatClock } from "../format";

export type RunFact = {
  id: number;
  /** Jour à Paris, AAAA-MM-JJ. */
  date: string;
  /** Heure de départ à Paris (0 à 23). */
  hour: number;
  type: string;
  distanceM: number;
  durationS: number;
  elevationM: number;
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
  marathon: Mark | null;
  longest: Mark | null;
  /** `date` : lundi de la semaine. */
  week: Mark | null;
  /** Semaines d'affilée avec au moins une sortie ; `date` : lundi de la dernière. */
  streak: Mark | null;
  currentStreak: number;
};

const HALF_M = 21097.5;
const MARATHON_M = 42195;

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
    marathon: fastest(MARATHON_M),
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
const COUNTS = {
  totalKm: 0,
  longestKm: 0,
  longestMin: 0,
  totalH: 0,
  runs: 0,
  weekKm: 0,
  monthKm: 0,
  weekRuns: 0,
  streak: 0,
  races: 0,
  bestClimb: 0,
  climb: 0,
  zen: 0,
  negative: 0,
  early: 0,
  noon: 0,
  night: 0,
  sundays: 0,
  weekdays: 0,
  seasons: 0,
  christmas: 0,
  newYear: 0,
};
/** Meilleurs temps (s) : plus petit = mieux. */
const TIMES = { km1: Infinity, km5: Infinity, km10: Infinity, half: Infinity };
type Tally = typeof COUNTS & typeof TIMES;

export const BADGE_GROUPS = ["Distance", "Cumul", "Régularité", "Vitesse", "Courses et dénivelé", "Style"] as const;
type Group = (typeof BADGE_GROUPS)[number];

/** `code` : identifiant unique, affiché dans l'hexagone. */
type BadgeDef = {
  group: Group;
  code: string;
  name: string;
  text: string;
  key: keyof Tally;
  target: number;
  unit: string;
  time?: boolean;
};

const BADGES: BadgeDef[] = [
  { group: "Distance", code: "5K", name: "Cinq", text: "Une sortie de 5 km", key: "longestKm", target: 5, unit: "km" },
  { group: "Distance", code: "10K", name: "Dix", text: "Une sortie de 10 km", key: "longestKm", target: 10, unit: "km" },
  { group: "Distance", code: "12K", name: "Douze", text: "Une sortie de 12 km", key: "longestKm", target: 12, unit: "km" },
  { group: "Distance", code: "15K", name: "Quinze", text: "Une sortie de 15 km", key: "longestKm", target: 15, unit: "km" },
  { group: "Distance", code: "18K", name: "Presque semi", text: "Une sortie de 18 km", key: "longestKm", target: 18, unit: "km" },
  { group: "Distance", code: "21K", name: "Semi-finisher", text: "Une sortie de 21 km", key: "longestKm", target: 21, unit: "km" },
  { group: "Distance", code: "30K", name: "Trente", text: "Une sortie de 30 km", key: "longestKm", target: 30, unit: "km" },
  { group: "Distance", code: "42K", name: "Marathonien", text: "Une sortie de 42 km", key: "longestKm", target: 42, unit: "km" },
  { group: "Distance", code: "1H", name: "Une heure debout", text: "Une sortie d’une heure", key: "longestMin", target: 60, unit: "min" },
  { group: "Distance", code: "1H30", name: "Endurant", text: "Une sortie de 1 h 30", key: "longestMin", target: 90, unit: "min" },
  { group: "Distance", code: "2H", name: "Au long cours", text: "Une sortie de 2 h", key: "longestMin", target: 120, unit: "min" },
  { group: "Cumul", code: "50", name: "Mise en jambes", text: "50 km au total", key: "totalKm", target: 50, unit: "km" },
  { group: "Cumul", code: "100", name: "Trois chiffres", text: "100 km au total", key: "totalKm", target: 100, unit: "km" },
  { group: "Cumul", code: "250", name: "Voyageur", text: "250 km au total", key: "totalKm", target: 250, unit: "km" },
  { group: "Cumul", code: "500", name: "Grand voyageur", text: "500 km au total", key: "totalKm", target: 500, unit: "km" },
  { group: "Cumul", code: "750", name: "Infatigable", text: "750 km au total", key: "totalKm", target: 750, unit: "km" },
  { group: "Cumul", code: "1000", name: "Millénaire", text: "1 000 km au total", key: "totalKm", target: 1000, unit: "km" },
  { group: "Cumul", code: "×10", name: "Dix sorties", text: "10 sorties au total", key: "runs", target: 10, unit: "sorties" },
  { group: "Cumul", code: "×50", name: "Habitué", text: "50 sorties au total", key: "runs", target: 50, unit: "sorties" },
  { group: "Cumul", code: "×100", name: "Cent sorties", text: "100 sorties au total", key: "runs", target: 100, unit: "sorties" },
  { group: "Cumul", code: "×200", name: "Pilier", text: "200 sorties au total", key: "runs", target: 200, unit: "sorties" },
  { group: "Cumul", code: "24H", name: "Un jour entier", text: "24 h de course au total", key: "totalH", target: 24, unit: "h" },
  { group: "Cumul", code: "50H", name: "Deux jours et quelques", text: "50 h de course au total", key: "totalH", target: 50, unit: "h" },
  { group: "Régularité", code: "S20", name: "Bonne semaine", text: "20 km dans une semaine", key: "weekKm", target: 20, unit: "km" },
  { group: "Régularité", code: "S30", name: "Grosse semaine", text: "30 km dans une semaine", key: "weekKm", target: 30, unit: "km" },
  { group: "Régularité", code: "M50", name: "Bon mois", text: "50 km en un mois", key: "monthKm", target: 50, unit: "km" },
  { group: "Régularité", code: "M100", name: "Centurion", text: "100 km en un mois", key: "monthKm", target: 100, unit: "km" },
  { group: "Régularité", code: "3/7", name: "Bien rempli", text: "3 sorties dans une semaine", key: "weekRuns", target: 3, unit: "sorties" },
  { group: "Régularité", code: "4/7", name: "Semaine chargée", text: "4 sorties dans une semaine", key: "weekRuns", target: 4, unit: "sorties" },
  { group: "Régularité", code: "4S", name: "Régulier", text: "4 semaines d’affilée", key: "streak", target: 4, unit: "semaines" },
  { group: "Régularité", code: "12S", name: "Machine", text: "12 semaines d’affilée", key: "streak", target: 12, unit: "semaines" },
  { group: "Régularité", code: "26S", name: "Six mois sans pause", text: "26 semaines d’affilée", key: "streak", target: 26, unit: "semaines" },
  { group: "Vitesse", code: "5:30", name: "Accélération", text: "1 km en 5:30", key: "km1", target: 330, unit: "", time: true },
  { group: "Vitesse", code: "5:00", name: "Éclair", text: "1 km en 5 min", key: "km1", target: 300, unit: "", time: true },
  { group: "Vitesse", code: "4:45", name: "Fusée", text: "1 km en 4:45", key: "km1", target: 285, unit: "", time: true },
  { group: "Vitesse", code: "30’", name: "Sous la demi-heure", text: "5 km en 30 min", key: "km5", target: 1800, unit: "", time: true },
  { group: "Vitesse", code: "27’", name: "Cinq rapide", text: "5 km en 27 min", key: "km5", target: 1620, unit: "", time: true },
  { group: "Vitesse", code: "65’", name: "Dix solide", text: "10 km en 1 h 05", key: "km10", target: 3900, unit: "", time: true },
  { group: "Vitesse", code: "60’", name: "Sous l’heure", text: "10 km en 1 h", key: "km10", target: 3600, unit: "", time: true },
  { group: "Vitesse", code: "2:15", name: "Semi maîtrisé", text: "Semi en 2 h 15", key: "half", target: 8100, unit: "", time: true },
  { group: "Vitesse", code: "2:00", name: "Moins de deux heures", text: "Semi en 2 h", key: "half", target: 7200, unit: "", time: true },
  { group: "Courses et dénivelé", code: "GO", name: "Dossard", text: "Courir une course", key: "races", target: 1, unit: "course" },
  { group: "Courses et dénivelé", code: "GO5", name: "Collectionneur", text: "5 courses", key: "races", target: 5, unit: "courses" },
  { group: "Courses et dénivelé", code: "D100", name: "Côte", text: "100 m de dénivelé dans une sortie", key: "bestClimb", target: 100, unit: "m" },
  { group: "Courses et dénivelé", code: "D1000", name: "Grimpeur", text: "1 000 m de dénivelé au total", key: "climb", target: 1000, unit: "m" },
  { group: "Courses et dénivelé", code: "MB", name: "Mont Blanc", text: "4 806 m de dénivelé au total", key: "climb", target: 4806, unit: "m" },
  { group: "Courses et dénivelé", code: "EV", name: "Everest", text: "8 849 m de dénivelé au total", key: "climb", target: 8849, unit: "m" },
  { group: "Style", code: "Z2", name: "Zen en zone 2", text: "5 footings à 80 % en zone 1 ou 2", key: "zen", target: 5, unit: "footings" },
  { group: "Style", code: "Z25", name: "Maître zen", text: "25 footings à 80 % en zone 1 ou 2", key: "zen", target: 25, unit: "footings" },
  { group: "Style", code: "FIN", name: "Bien géré", text: "5 sorties de 5 km avec la 2e moitié plus rapide", key: "negative", target: 5, unit: "sorties" },
  { group: "Style", code: "AM", name: "Lève-tôt", text: "5 sorties avant 8 h", key: "early", target: 5, unit: "sorties" },
  { group: "Style", code: "MIDI", name: "Pause déjeuner", text: "5 sorties entre 12 h et 14 h", key: "noon", target: 5, unit: "sorties" },
  { group: "Style", code: "PM", name: "Noctambule", text: "5 sorties après 21 h", key: "night", target: 5, unit: "sorties" },
  { group: "Style", code: "DIM", name: "Rituel du dimanche", text: "10 sorties le dimanche", key: "sundays", target: 10, unit: "sorties" },
  { group: "Style", code: "7J", name: "Tous les jours", text: "Avoir couru chaque jour de la semaine", key: "weekdays", target: 7, unit: "jours" },
  { group: "Style", code: "4SA", name: "Quatre saisons", text: "Avoir couru à chaque saison", key: "seasons", target: 4, unit: "saisons" },
  { group: "Style", code: "25.12", name: "Père Noël", text: "Courir le 25 décembre", key: "christmas", target: 1, unit: "sortie" },
  { group: "Style", code: "1.1", name: "Bonne résolution", text: "Courir le 1er janvier", key: "newYear", target: 1, unit: "sortie" },
];

/** Nombre de succès par groupe, connu sans lire les séances. */
export const BADGE_COUNTS = BADGE_GROUPS.map((g) => BADGES.filter((b) => b.group === g).length);

export type Badge = {
  group: Group;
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

/** Deuxième moitié plus rapide que la première, sur 5 km au moins. */
const isNegativeSplit = (r: RunFact) => {
  const total = r.d.at(-1) ?? 0;
  if (total < 5000 || r.distanceM < 5000) return false;
  const k = r.d.findIndex((x) => x >= total / 2);
  const half = r.t[k - 1] + ((total / 2 - r.d[k - 1]) / (r.d[k] - r.d[k - 1])) * (r.t[k] - r.t[k - 1]);
  return (r.t.at(-1) ?? 0) - half < half - r.t[0];
};

/** `runs` : toutes les séances, de la plus ancienne à la plus récente. */
export function computeBadges(runs: RunFact[]): Badge[] {
  const tally: Tally = { ...COUNTS, ...TIMES };
  const months = new Map<string, number>();
  const weeks = new Map<string, number>();
  const weekKm = new Map<string, number>();
  const weekdays = new Set<number>();
  const seasons = new Set<number>();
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
    weekKm.set(week, (weekKm.get(week) ?? 0) + km);
    weekdays.add(parisDay(dayAsDate(r.date)).weekday);
    // Saisons par mois entiers : hiver = décembre à février.
    seasons.add(Math.floor((Number(r.date.slice(5, 7)) % 12) / 3));
    if (week !== lastWeek) streak = lastWeek && addDays(lastWeek, 7) === week ? streak + 1 : 1;
    lastWeek = week;

    tally.runs += 1;
    tally.totalKm += km;
    tally.totalH += r.durationS / 3600;
    tally.longestMin = Math.max(tally.longestMin, r.durationS / 60);
    tally.weekKm = Math.max(tally.weekKm, weekKm.get(week)!);
    tally.climb += r.elevationM;
    tally.bestClimb = Math.max(tally.bestClimb, r.elevationM);
    tally.weekdays = weekdays.size;
    tally.seasons = seasons.size;
    if (parisDay(dayAsDate(r.date)).weekday === 7) tally.sundays += 1;
    if (r.date.endsWith("-12-25")) tally.christmas += 1;
    if (r.date.endsWith("-01-01")) tally.newYear += 1;
    if (r.hour >= 12 && r.hour < 14) tally.noon += 1;
    if (isNegativeSplit(r)) tally.negative += 1;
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
    tally.half = Math.min(tally.half, bestWindow(r.d, r.t, HALF_M) ?? Infinity);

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
    return { group: b.group, code: b.code, name: b.name, text: b.text, progress: got ? 1 : Math.min(0.99, Math.max(0, raw)), status, unlocked: got };
  });
}
