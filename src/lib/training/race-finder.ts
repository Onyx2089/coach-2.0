// Choisir quand courir une prochaine course, selon le plan et les courses déjà prévues. Fonctions pures.
import { addDays, parisMidnight } from "../dates";
import { dayDiff, MAIN_RACE_GAP, MAX_STRETCH, recoveryAfter } from "./races";

export const FINDER_DISTANCES = [
  { key: 5000, label: "5 km" },
  { key: 10000, label: "10 km" },
  { key: 21097.5, label: "Semi" },
  { key: 42195, label: "Marathon" },
] as const;

export const REGIONS = [
  "Toute la France",
  "Auvergne-Rhône-Alpes",
  "Bourgogne-Franche-Comté",
  "Bretagne",
  "Centre-Val de Loire",
  "Corse",
  "Grand Est",
  "Hauts-de-France",
  "Île-de-France",
  "Normandie",
  "Nouvelle-Aquitaine",
  "Occitanie",
  "Pays de la Loire",
  "Provence-Alpes-Côte d’Azur",
] as const;

/**
 * Identifiants des zones chez Finishers (`location_v`), relevés dans l'adresse de recherches faites à
 * la main sur leur site. Une zone absente d'ici reste à choisir chez eux.
 */
const FINISHERS_ZONES: Partial<Record<string, string>> = {
  "Île-de-France": "c9bc59ed-d09a-4e87-ba52-8422e00f902d",
};

/** Distances acceptées autour de la distance choisie (m), comme dans leur filtre. */
const MARGIN_M = 1000;

/**
 * Recherche Finishers avec les filtres déjà réglés : courses sur route, distance, mois (AAAA-MM) et zone.
 * Leurs conditions interdisent de récupérer leurs courses (article 13.4) : on ouvre seulement leur
 * site, rien n'est lu ni copié. `zoneSet` : faux si la zone reste à choisir.
 */
export function finishersSearch(distanceM: number, region: string, month: string): { url: string; zoneSet: boolean } {
  const zone = FINISHERS_ZONES[region];
  const seconds = (ymd: string) => parisMidnight(ymd).getTime() / 1000;
  const first = `${month}-01`;
  const next = `${addDays(first, 31).slice(0, 7)}-01`;
  const km = Math.round(distanceM / 1000) * 1000;
  const query = new URLSearchParams({
    discipline: "road",
    ...(zone && { location_t: "level1AdminArea", location_l: region, location_v: zone, location_r: "20" }),
    start: String(seconds(first)),
    end: String(seconds(next) - 1),
    dmin: String(km - MARGIN_M),
    dmax: String(km + MARGIN_M),
  });
  return { url: `https://www.finishers.com/courses?${query}`, zoneSet: zone !== undefined };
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
