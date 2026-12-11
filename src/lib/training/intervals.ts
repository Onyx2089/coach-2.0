// Séances du plan traduites pour Intervals.icu, qui les envoie à Garmin Connect puis à la montre.
// Fonctions pures. Syntaxe des étapes : https://forum.intervals.icu/t/workout-builder-syntax-quick-guide/123701
// Les zones « Z1 HR », « Z2 HR » sont celles d'Intervals.icu : `hrZones` les recopie depuis celles de Garmin.
import { formatPace } from "../format";
import { isTest } from "./cycle";
import { sessionName, sessionSize } from "./labels";
import type { Range } from "./zones";

export type IntervalsSession = {
  date: string;
  type: Parameters<typeof sessionName>[0]["type"];
  targetDurationS: number | null;
  targetDistanceM: number;
  description: string | null;
  race?: { name: string; targetTimeS: number | null } | null;
  eve: boolean;
};

/** Allures (s/km) connues, pour les répétitions : soutenue, et course principale. */
export type Paces = { tempo: Range | null; race: Range | null };

export type IntervalsEvent = {
  external_id: string;
  start_date_local: string;
  category: "WORKOUT";
  type: "Run";
  name: string;
  description: string;
  moving_time?: number;
};

/** Préfixe des séances créées par Coach 2.0 : les autres, ajoutées à la main, ne sont jamais touchées. */
export const EXTERNAL_PREFIX = "coach2-";

const min = (s: number) => Math.max(1, Math.round(s / 60));
/** « 5:10/km-5:30/km Pace », ou une seule allure. Plus rapide d'abord. */
const pace = (r: Range) => {
  const [a, b] = [formatPace(Math.min(r.from, r.to)), formatPace(Math.max(r.from, r.to))];
  return a === b ? `${a}/km Pace` : `${a}/km-${b}/km Pace`;
};
const km = (m: number) => `${Math.round(m / 100) / 10}km`;

/**
 * Fractionné écrit par le générateur : « 15 min faciles, 3 × 5 min à allure soutenue (2 min de trot
 * entre chaque), puis retour au calme. » Null si la description ne suit pas ce modèle.
 */
export function parseIntervals(text: string): { warmupS: number; reps: number; repS: number; restS: number; kind: "soutenue" | "course" | "vite" } | null {
  const warm = text.match(/(\d+) min faciles/);
  const set = text.match(/(\d+) × (\d+) min/);
  const rest = text.match(/\((\d+) min( 30)? de trot/);
  if (!warm || !set || !rest) return null;
  const kind = text.includes("allure de la course") ? "course" : text.includes("allure soutenue") ? "soutenue" : "vite";
  return {
    warmupS: Number(warm[1]) * 60,
    reps: Number(set[1]),
    repS: Number(set[2]) * 60,
    restS: Number(rest[1]) * 60 + (rest[2] ? 30 : 0),
    kind,
  };
}

/** Étapes de la séance, au format texte d'Intervals.icu. */
export function workoutText(s: IntervalsSession, paces: Paces): string {
  const total = s.targetDurationS;

  if (s.type === "course") {
    const target = s.race?.targetTimeS ?? null;
    const step = target ? ` ${pace({ from: target / (s.targetDistanceM / 1000), to: target / (s.targetDistanceM / 1000) })}` : "";
    return `Warmup\n- Échauffement 10m Z1 HR\n\nMain Set\n- Course ${km(s.targetDistanceM)}${step}`;
  }

  if (s.eve) {
    return "Warmup\n- Très facile 15m Z1 HR\n\nMain Set 4x\n- Accélération 15s\n- Trot 1m Z1 HR";
  }

  if (isTest(s.description)) {
    return "Warmup\n- Facile 15m Z2 HR\n\nMain Set\n- Test à fond, régulier 5km\n\nCooldown\n- Trot 5m Z1 HR";
  }

  if (s.type === "fractionne" && s.description && total) {
    const p = parseIntervals(s.description);
    if (p) {
      const target =
        p.kind === "soutenue" && paces.tempo
          ? pace(paces.tempo)
          : p.kind === "course" && paces.race
            ? pace(paces.race)
            : p.kind === "vite"
              ? ""
              : "Z4 HR";
      const cue = p.kind === "vite" ? "Vite" : p.kind === "course" ? "Allure course" : "Allure soutenue";
      const cooldownS = total - p.warmupS - p.reps * (p.repS + p.restS);
      return [
        `Warmup\n- Facile ${min(p.warmupS)}m Z2 HR`,
        `Main Set ${p.reps}x\n- ${cue} ${min(p.repS)}m${target ? ` ${target}` : ""}\n- Trot ${p.restS % 60 ? `${Math.floor(p.restS / 60)}m${p.restS % 60}s` : `${p.restS / 60}m`} Z1 HR`,
        ...(cooldownS >= 60 ? [`Cooldown\n- Retour au calme ${min(cooldownS)}m Z1 HR`] : []),
      ].join("\n\n");
    }
  }

  // Fractionné au texte inconnu : la durée seule, la consigne reste sur l'écran Plan.
  if (s.type === "fractionne") return `- Fractionné, voir le plan ${total ? `${min(total)}m` : km(s.targetDistanceM)}`;
  // Footing et sortie longue : la durée, en zone 2.
  return total ? `- Zone 2 ${min(total)}m Z2 HR` : `- Zone 2 ${km(s.targetDistanceM)} Z2 HR`;
}

/** Une séance par jour et par rang : `coach2-2026-12-14-0`. */
export function toEvents(sessions: IntervalsSession[], paces: Paces): IntervalsEvent[] {
  const rank = new Map<string, number>();
  return sessions.map((s) => {
    const n = rank.get(s.date) ?? 0;
    rank.set(s.date, n + 1);
    return {
      external_id: `${EXTERNAL_PREFIX}${s.date}-${n}`,
      start_date_local: `${s.date}T00:00:00`,
      category: "WORKOUT",
      type: "Run",
      name: `${sessionName(s)} ${sessionSize(s.targetDurationS, s.targetDistanceM)}`,
      description: workoutText(s, paces),
      ...(s.targetDurationS ? { moving_time: s.targetDurationS } : {}),
    };
  });
}

/**
 * Zones de fréquence d'Intervals.icu (limite haute de chaque zone, la dernière = fréquence max),
 * tirées des limites Garmin (premier bpm des zones 2 à 5). Null s'il en manque une.
 */
export function hrZones(limits: (number | null)[], maxHr: number | null): number[] | null {
  if (limits.length !== 4 || limits.some((l) => l === null) || !maxHr) return null;
  const tops = (limits as number[]).map((l) => l - 1);
  return [...tops, Math.max(maxHr, tops[3] + 1)];
}
