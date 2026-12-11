// Courses secondaires : leur effet sur le plan. Fonctions pures.
//
// Rien n'est écrit dans le plan : l'effet est recalculé à chaque lecture. Supprimer ou déplacer
// une course remet donc d'elle-même les séances d'origine.
import { addDays } from "../dates";
import { formatDuration } from "../format";
import { paceHint, type SessionType } from "./generate";
import { round5min, roundHalfKm } from "./pace";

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
  /** Durée prévue (s) ; null pour une course. */
  durationS: number | null;
  /** Distance de la course, ou estimation d'après la durée. */
  distanceM: number;
  description: string | null;
  /** Renseigné pour une course secondaire (la principale fait partie du plan). */
  race?: { id: number; name: string; targetTimeS: number | null };
  /** Séance de préparation, la veille d'une course. */
  eve?: boolean;
};

/** Jours entre deux dates YYYY-MM-DD (positif si `b` est après `a`). */
export const dayDiff = (a: string, b: string) =>
  Math.round((new Date(`${b}T12:00:00Z`).getTime() - new Date(`${a}T12:00:00Z`).getTime()) / 86400000);

const NO_QUALITY = "Zone 2, allure où tu peux parler. Pas de fractionné :";

/** Durée d'une séance courte, avant ou après une course. */
const SHORT_S = 35 * 60;

/** Séance ramenée à une autre durée ; sa distance estimée suit. */
function resize(s: DatedSession, durationS: number): DatedSession {
  if (!s.durationS || durationS === s.durationS) return s;
  return { ...s, durationS, distanceM: roundHalfKm((s.distanceM * durationS) / s.durationS) };
}
const shorten = (s: DatedSession) => resize(s, Math.min(s.durationS ?? 0, SHORT_S));

/** Au-delà, la sortie longue qui suit est raccourcie même en fin de récupération. */
const LONG_RACE_M = 15000;

/** Récupération après une course, d'après sa distance : 10 km → 1 jour sans courir et 7 faciles, 16 km → 3 et 11. */
export function recoveryAfter(distanceM: number, timed: boolean): { restDays: number; easyDays: number } {
  const km = distanceM / 1000;
  return { restDays: Math.max(0, Math.ceil(km / 5) - 1), easyDays: Math.max(timed ? 7 : 0, Math.round(km * 0.7)) };
}

/** Séance qui suit une course de `d` jours : supprimée (null), allégée ou inchangée. */
function recover(s: DatedSession, race: SecondaryRace, d: number): DatedSession | null {
  const { restDays, easyDays } = recoveryAfter(race.distanceM, race.targetTimeS !== null);
  if (d <= restDays) return null;
  if (d > easyDays) return s;
  const early = d <= easyDays / 2;
  const why = `tu récupères de « ${race.name} ».`;
  if (s.type === "sortie_longue") {
    if (!early && race.distanceM < LONG_RACE_M) return s;
    return { ...resize(s, round5min((s.durationS ?? 0) * 0.7)), description: `Tout en zone 2. Sortie raccourcie : ${why}` };
  }
  const sized = early ? shorten(s) : s;
  if (s.type === "fractionne") return { ...sized, type: "footing", description: `${NO_QUALITY} ${why}` };
  return early ? { ...sized, description: `Très facile, en zone 2 : ${why} Si tu as encore mal aux jambes, attends un jour de plus.` } : s;
}

function raceDescription(r: SecondaryRace): string {
  const { restDays, easyDays } = recoveryAfter(r.distanceM, r.targetTimeS !== null);
  const rest = restDays ? `${restDays} jour${restDays > 1 ? "s" : ""} sans courir, et ` : "";
  return `${raceGoal(r)} Ensuite : ${rest}pas de fractionné pendant ${easyDays} jours.`;
}

function raceGoal(r: SecondaryRace): string {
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
    .flatMap((s): DatedSession | DatedSession[] => {
      if (s.type === "course" || s.date < race.since) return s;
      const d = dayDiff(race.date, s.date);
      if (d > 0) return recover(s, race, d) ?? [];
      if (d < 0 && d >= -6) {
        // La veille d'une course, séance courte ; pour viser un temps, dès trois jours avant.
        const sized = d >= (timed ? -3 : -1) ? shorten(s) : s;
        if (s.type === "fractionne") {
          return { ...sized, type: "footing", description: `${NO_QUALITY} tu cours « ${race.name} » cette semaine.` };
        }
        return s.type === "footing" ? sized : s;
      }
      return s;
    });
  out.push({
    id: -race.id, // Négatif : ne se confond jamais avec une séance enregistrée.
    date: race.date,
    type: "course",
    durationS: null,
    distanceM: race.distanceM,
    description: raceDescription(race),
    race: { id: race.id, name: race.name, targetTimeS: race.targetTimeS },
  });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Course courue avant le début du plan : seule sa récupération compte. */
function recoverFromPast(sessions: DatedSession[], race: SecondaryRace): DatedSession[] {
  return sessions.flatMap((s) => (s.type === "course" ? s : (recover(s, race, dayDiff(race.date, s.date)) ?? [])));
}

/** Séance de la veille : réveiller les jambes sans les fatiguer. */
const EVE_S = 20 * 60;
/** Identifiant d'une séance de veille ajoutée : loin de ceux des courses secondaires, unique par course. */
const EVE_ID = -500_000;

/**
 * Ajoute une courte séance la veille de chaque course. Elle remplace celle de ce jour, ou le footing
 * de l'avant-veille, pour ne pas courir trois jours de suite. `pace` : allure habituelle (s/km).
 */
function addEves(sessions: DatedSession[], races: SecondaryRace[], planStart: string, pace: number): DatedSession[] {
  const courses = sessions.filter((s) => s.type === "course");
  return courses
    .reduce((out, course) => {
      const date = addDays(course.date, -1);
      const since = races.find((r) => r.id === course.race?.id)?.since ?? planStart;
      // Encore en récupération d'une autre course (ou course ce jour-là) : repos.
      const busy = [...courses, ...races].some((c) => {
        const d = dayDiff(c.date, date);
        return d >= 0 && d <= recoveryAfter(c.distanceM, false).restDays;
      });
      if (date < since || date < planStart || busy) return out;
      const sameDay = out.find((s) => s.date === date);
      const moved = sameDay ?? out.find((s) => s.type === "footing" && !s.eve && s.date === addDays(date, -1) && s.date >= since);
      const name = course.race ? `« ${course.race.name} »` : "ta course principale";
      const eve: DatedSession = {
        id: moved?.id ?? EVE_ID + course.id,
        date,
        type: "footing",
        durationS: EVE_S,
        distanceM: roundHalfKm((EVE_S / pace) * 1000),
        description: `Pour réveiller tes jambes avant ${name} : 15 min très faciles, puis 4 accélérations de 15 s, avec 1 min de trot entre chaque. Arrête-toi là, même si tu te sens bien.`,
        eve: true,
      };
      return [...out.filter((s) => s !== moved), eve];
    }, sessions)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Séances du plan une fois les courses secondaires et les veilles de course intégrées (les courses
 * d'après le plan sont ignorées). `pace` : allure habituelle (s/km).
 */
export function applyRaces(
  sessions: DatedSession[],
  races: SecondaryRace[],
  plan: { start: string; end: string; pace: number },
): DatedSession[] {
  const inPlan = races.filter((r) => r.date <= plan.end).sort((a, b) => a.date.localeCompare(b.date));
  const merged = inPlan.reduce((out, r) => (r.date < plan.start ? recoverFromPast(out, r) : applyRace(out, r)), sessions);
  return addEves(merged, inPlan, plan.start, plan.pace);
}

export type SessionChange = { date: string; before: DatedSession | null; after: DatedSession | null };

/** Différences jour par jour entre deux versions du plan. */
export function diffSessions(before: DatedSession[], after: DatedSession[]): SessionChange[] {
  const dates = [...new Set([...before, ...after].map((s) => s.date))].sort();
  return dates.flatMap((date) => {
    const b = before.find((s) => s.date === date) ?? null;
    const a = after.find((s) => s.date === date) ?? null;
    const same = a && b && a.type === b.type && a.durationS === b.durationS && a.distanceM === b.distanceM && a.race?.name === b.race?.name && a.eve === b.eve;
    return same ? [] : [{ date, before: b, after: a }];
  });
}

/** Jours à garder libres avant et après la course principale. */
export const MAIN_RACE_GAP = 14;
/** Au-delà de cette fois la plus longue sortie, une course est trop longue pour être bien préparée. */
export const MAX_STRETCH = 1.3;

/** Alertes, jamais bloquantes. `sessions` : le plan sans cette course. */
export function raceWarnings(
  race: Pick<SecondaryRace, "date" | "distanceM">,
  sessions: DatedSession[],
  mainDate: string | null,
): string[] {
  const out: string[] = [];
  if (mainDate) {
    const d = dayDiff(race.date, mainDate);
    if (d > 0 && d <= MAIN_RACE_GAP) {
      out.push(`Elle tombe ${d === 1 ? "la veille" : `${d} jours avant`} ta course principale : tu risques d’y arriver avec de la fatigue.`);
    }
    if (d < 0 && d >= -MAIN_RACE_GAP) {
      out.push("Elle tombe moins de 2 semaines après ta course principale : laisse-toi le temps de récupérer.");
    }
  }
  const longest = Math.max(0, ...sessions.filter((s) => s.type === "sortie_longue" && s.date <= race.date).map((s) => s.distanceM));
  if (longest > 0 && race.distanceM > longest * MAX_STRETCH) {
    const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
    out.push(
      `Elle est nettement plus longue que ce que tu auras couru d’ici là (environ ${nf.format(longest / 1000)} km au plus). Pars prudemment, ou choisis une distance plus courte.`,
    );
  }
  return out;
}
