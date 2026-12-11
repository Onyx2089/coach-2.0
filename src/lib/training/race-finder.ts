// Choisir quand courir une prochaine course, selon le plan et les courses déjà prévues. Fonctions pures.
import { addDays, parisMidnight } from "../dates";
import { dayDiff, MAIN_RACE_GAP, MAX_STRETCH, recoveryAfter } from "./races";

export const FINDER_DISTANCES = [
  { key: 5000, label: "5 km" },
  { key: 10000, label: "10 km" },
  { key: 21097.5, label: "Semi" },
  { key: 42195, label: "Marathon" },
] as const;

/**
 * Lieux de la recherche : nom et identifiant chez Finishers (`location_v`), relevés à la main dans
 * l'adresse de leur page de recherche.
 */
export const PLACES: readonly { name: string; id: string }[] = [
  { name: "France", id: "02f131b5-2117-4cc2-8074-e2330779abe8" },
  { name: "Auvergne-Rhône-Alpes", id: "8a62ee87-b57d-4ece-8d19-67e8026f5793" },
  { name: "Bourgogne-Franche-Comté", id: "af420965-fd50-43f2-b1cf-0c2ee1cbe649" },
  { name: "Bretagne", id: "63f447f4-fea3-45c4-ab98-b6235c0b8d1a" },
  { name: "Centre-Val de Loire", id: "eca9ef37-10fc-420f-bbaa-728281a07860" },
  { name: "Corse", id: "71cc05a9-7df1-4ad8-8a96-0ea0e4e3038e" },
  { name: "Grand Est", id: "57520827-8dc7-4f44-a554-0b6ed5700e02" },
  { name: "Hauts-de-France", id: "d94645df-7dcd-4950-99b1-582d8c009024" },
  { name: "Île-de-France", id: "c9bc59ed-d09a-4e87-ba52-8422e00f902d" },
  { name: "Normandie", id: "e8a57e13-f312-42ea-b82b-4763c8a71efc" },
  { name: "Nouvelle-Aquitaine", id: "08b180e9-8083-4ca9-811a-2ac481ef3a11" },
  { name: "Occitanie", id: "05422728-9791-480e-979b-a64e381c0f91" },
  { name: "Pays de la Loire", id: "ef434e6b-4462-49bf-9cab-b1e44747350e" },
  { name: "Provence-Alpes-Côte d'Azur", id: "d4cb7b23-d4f5-4194-803e-08fdd9903ebc" },
];

/** Distances acceptées autour de la distance choisie (m), comme dans leur filtre. */
const MARGIN_M = 1000;

/**
 * Recherche Finishers avec les filtres déjà réglés : courses sur route, distance, mois (AAAA-MM) et lieu.
 * Leurs conditions interdisent de récupérer leurs courses (article 13.4) : on ouvre seulement leur
 * site, rien n'est lu ni copié.
 */
export function finishersUrl(distanceM: number, place: string, month: string): string {
  const { name, id } = PLACES.find((p) => p.name === place) ?? PLACES[0];
  const seconds = (ymd: string) => parisMidnight(ymd).getTime() / 1000;
  const first = `${month}-01`;
  const next = `${addDays(first, 31).slice(0, 7)}-01`;
  const km = Math.round(distanceM / 1000) * 1000;
  const query = new URLSearchParams({
    discipline: "road",
    location_t: name === "France" ? "country" : "level1AdminArea",
    location_l: name,
    location_v: id,
    location_r: "20",
    start: String(seconds(first)),
    end: String(seconds(next) - 1),
    dmin: String(km - MARGIN_M),
    dmax: String(km + MARGIN_M),
  });
  // Espaces écrits comme dans leurs adresses.
  return `https://www.finishers.com/courses?${query.toString().replaceAll("+", "%20")}`;
}

/** Course déjà prévue. */
export type KnownRace = { name: string; date: string; distanceM: number; timed: boolean; main: boolean };
export type LongRun = { date: string; distanceM: number };

export type Weekend = {
  saturday: string;
  sunday: string;
  level: "bon" | "prudence" | "eviter";
  reason: string;
};

/** Les `n` mois à partir de celui d'aujourd'hui, en AAAA-MM. */
export function monthsFrom(today: string, n: number): string[] {
  const [y, m] = today.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const k = m - 1 + i;
    return `${y + Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, "0")}`;
  });
}

function judge(sunday: string, distanceM: number, races: KnownRace[], longRuns: LongRun[]): Pick<Weekend, "level" | "reason"> {
  const near = races.map((r) => ({ r, d: dayDiff(sunday, r.date) })).sort((a, b) => Math.abs(a.d) - Math.abs(b.d));
  const same = near.find(({ d }) => d === 0 || d === -1);
  if (same) return { level: "eviter", reason: `Tu cours déjà « ${same.r.name} ».` };

  // Ce que le plan aura préparé d'ici là, sorties longues et courses comprises.
  const longest = Math.max(0, ...[...longRuns, ...races].filter((x) => x.date < sunday).map((x) => x.distanceM));
  const tooLong = `Trop tôt pour cette distance : environ ${Math.round(longest / 1000)} km au plus d’ici là.`;
  if (longest > 0 && distanceM > longest * 1.8) return { level: "eviter", reason: tooLong };

  const after = recoveryAfter(distanceM, false).easyDays;
  const close = near.flatMap(({ r, d }): Pick<Weekend, "level" | "reason">[] => {
    const level = r.main ? "eviter" : "prudence";
    const gap = r.main ? MAIN_RACE_GAP : 0;
    if (d > 0 && d <= Math.max(gap, after)) {
      return [{ level, reason: `« ${r.name} » arrive ${d} jour${d > 1 ? "s" : ""} plus tard : trop court pour récupérer.` }];
    }
    if (d < 0 && -d <= Math.max(gap, recoveryAfter(r.distanceM, r.timed).easyDays)) {
      return [{ level, reason: `Tu récupères encore de « ${r.name} ».` }];
    }
    return [];
  });
  // Le plus grave d'abord, sinon la course la plus proche.
  const worst = close.find((c) => c.level === "eviter") ?? close[0];
  if (worst) return worst;
  if (longest > 0 && distanceM > longest * MAX_STRETCH) return { level: "prudence", reason: tooLong };
  return { level: "bon", reason: "Compatible avec ton plan et tes autres courses." };
}

/** Week-ends d'un mois (AAAA-MM), rangés par leur dimanche, sans ceux déjà passés. */
export function weekendsOf(month: string, today: string, distanceM: number, races: KnownRace[], longRuns: LongRun[]): Weekend[] {
  const first = `${month}-01`;
  const out: Weekend[] = [];
  const weekday = new Date(`${first}T12:00:00Z`).getUTCDay();
  for (let sunday = addDays(first, (7 - weekday) % 7); sunday.startsWith(month); sunday = addDays(sunday, 7)) {
    if (sunday < today) continue;
    out.push({ saturday: addDays(sunday, -1), sunday, ...judge(sunday, distanceM, races, longRuns) });
  }
  return out;
}
