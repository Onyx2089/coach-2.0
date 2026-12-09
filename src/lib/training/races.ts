// Courses secondaires : leur effet sur le plan. Fonctions pures.
//
// Rien n'est écrit dans le plan : l'effet est recalculé à chaque lecture. Supprimer ou déplacer
// une course remet donc d'elle-même les séances d'origine.
import { formatDuration } from "../format";
import { paceHint, type SessionType } from "./generate";

export type SecondaryRace = {
  id: number;
  name: string;
  date: string;
  distanceM: number;
  /** Temps visé (s), ou null si le but est de la finir. */
  targetTimeS: number | null;
  /** Jour de l'ajout : les séances d'avant ne bougent pas. */
  since: string;
};

export type DatedSession = {
  id: number;
  date: string;
  type: SessionType | "autre";
  distanceM: number;
  description: string | null;
  /** Renseigné pour une course secondaire (la principale fait partie du plan). */
  race?: { id: number; name: string; targetTimeS: number | null };
};

/** Jours entre deux dates YYYY-MM-DD (positif si `b` est après `a`). */
export const dayDiff = (a: string, b: string) =>
  Math.round((new Date(`${b}T12:00:00Z`).getTime() - new Date(`${a}T12:00:00Z`).getTime()) / 86400000);

const NO_QUALITY = "Zone 2, allure où tu peux parler. Pas de fractionné :";

function raceDescription(r: SecondaryRace): string {
  return r.targetTimeS
    ? `But : ${formatDuration(r.targetTimeS)}.${paceHint(r.targetTimeS, r.distanceM)} Échauffe-toi 10 à 15 min en trottinant, et ne pars pas trop vite.`
    : "But : la finir. Pars tranquille et garde de la marge : ta priorité reste ta course principale.";
}

/**
 * Séances que la course remplace : celle du même jour et la sortie longue voisine (à un jour près, ou
 * deux si la course est longue elle aussi), sinon la séance la plus proche.
 */
function replacedBy(race: SecondaryRace, sessions: DatedSession[]): Set<number> {
  const free = sessions.filter((s) => s.type !== "course" && s.date >= race.since);
  const gap = (s: DatedSession) => Math.abs(dayDiff(race.date, s.date));
  const reach = (s: DatedSession) => (race.distanceM >= s.distanceM / 2 ? 2 : 1);
  const direct = free.filter((s) => gap(s) === 0 || (s.type === "sortie_longue" && gap(s) <= reach(s)));
  if (direct.length) return new Set(direct.map((s) => s.id));
  const [nearest] = free.filter((s) => gap(s) <= 3).sort((a, b) => gap(a) - gap(b) || a.date.localeCompare(b.date));
  return new Set(nearest ? [nearest.id] : []);
}

function applyRace(sessions: DatedSession[], race: SecondaryRace): DatedSession[] {
  // Course déjà au plan (ancienne principale, par exemple) : rien à ajouter.
  if (sessions.some((s) => s.type === "course" && s.date === race.date)) return sessions;
  const replaced = replacedBy(race, sessions);
  const timed = race.targetTimeS !== null;

  const out = sessions
    .filter((s) => !replaced.has(s.id))
    .map((s): DatedSession => {
      if (s.type === "course" || s.date < race.since) return s;
      const d = dayDiff(race.date, s.date);
      if (d < 0 && d >= -6) {
        // La veille d'une course, séance courte ; pour viser un temps, dès trois jours avant.
        const distanceM = d >= (timed ? -3 : -1) ? Math.min(s.distanceM, 4000) : s.distanceM;
        if (s.type === "fractionne") {
          return { ...s, type: "footing", distanceM, description: `${NO_QUALITY} tu cours « ${race.name} » cette semaine.` };
        }
        return s.type === "footing" ? { ...s, distanceM } : s;
      }
      if (timed && d > 0 && d <= 7 && s.type === "fractionne") {
        return { ...s, type: "footing", description: `${NO_QUALITY} tu récupères de « ${race.name} ».` };
      }
      return s;
    });
  out.push({
    id: -race.id, // Négatif : ne se confond jamais avec une séance enregistrée.
    date: race.date,
    type: "course",
    distanceM: race.distanceM,
    description: raceDescription(race),
    race: { id: race.id, name: race.name, targetTimeS: race.targetTimeS },
  });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Séances du plan une fois les courses secondaires intégrées (celles hors du plan sont ignorées). */
export function applyRaces(
  sessions: DatedSession[],
  races: SecondaryRace[],
  plan: { start: string; end: string },
): DatedSession[] {
  return races
    .filter((r) => r.date >= plan.start && r.date <= plan.end)
    .sort((a, b) => a.date.localeCompare(b.date))
    .reduce(applyRace, sessions);
}

export type SessionChange = { date: string; before: DatedSession | null; after: DatedSession | null };

/** Différences jour par jour entre deux versions du plan. */
export function diffSessions(before: DatedSession[], after: DatedSession[]): SessionChange[] {
  const dates = [...new Set([...before, ...after].map((s) => s.date))].sort();
  return dates.flatMap((date) => {
    const b = before.find((s) => s.date === date) ?? null;
    const a = after.find((s) => s.date === date) ?? null;
    const same = a && b && a.type === b.type && a.distanceM === b.distanceM && a.race?.name === b.race?.name;
    return same ? [] : [{ date, before: b, after: a }];
  });
}

/** Alertes, jamais bloquantes. `sessions` : le plan sans cette course. */
export function raceWarnings(
  race: Pick<SecondaryRace, "date" | "distanceM">,
  sessions: DatedSession[],
  mainDate: string | null,
): string[] {
  const out: string[] = [];
  if (mainDate) {
    const d = dayDiff(race.date, mainDate);
    if (d > 0 && d <= 14) {
      out.push(`Elle tombe ${d === 1 ? "la veille" : `${d} jours avant`} ta course principale : tu risques d’y arriver fatigué.`);
    }
    if (d < 0 && d >= -14) {
      out.push("Elle tombe moins de 2 semaines après ta course principale : laisse-toi le temps de récupérer.");
    }
  }
  const longest = Math.max(0, ...sessions.filter((s) => s.type === "sortie_longue" && s.date <= race.date).map((s) => s.distanceM));
  if (longest > 0 && race.distanceM > longest * 1.3) {
    const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
    out.push(
      `Elle est nettement plus longue que ce que tu auras couru d’ici là (${nf.format(longest / 1000)} km au plus). Pars prudemment, ou choisis une distance plus courte.`,
    );
  }
  return out;
}
