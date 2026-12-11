// Analyse d'une séance par des règles fixes, sans IA. Fonctions pures.
import { formatDuration, formatKm, formatPace } from "../format";
import { adviceFor, EFFORTS, PAINS, type Feeling } from "./feeling";
import { SESSION_LABELS, sessionSize } from "./labels";
import { recoveryAfter } from "./races";
import type { ZoneTimes } from "./zones";

export type Tone = "ok" | "attention" | "alerte" | "info";

/** Part du temps en zones 4 et 5 (%) au-delà de laquelle une séance facile ne l'est plus. */
const HARD_PCT = 30;
/** Part du temps en zones 1 et 2 (%) visée en séance facile, comme sur l'écran Zones. */
const EASY_PCT = 80;
/** Fréquence moyenne « juste au-dessus » : jusqu'à ce nombre de bpm après le début de la zone 4. */
const JUST_ABOVE_BPM = 5;

export type EasyIntensity = "facile" | "moyenne" | "juste" | "forte";

/** Intensité d'une séance qui devait être facile. `z4` : premier bpm de la zone 4, s'il est connu. */
export function easyIntensity(s: { easyPct: number; hardPct: number; avgHr: number | null; z4: number | null }): EasyIntensity {
  if (s.hardPct > HARD_PCT) return s.avgHr && s.z4 && s.avgHr <= s.z4 + JUST_ABOVE_BPM ? "juste" : "forte";
  return s.easyPct >= EASY_PCT ? "facile" : "moyenne";
}

/** Message d'une séance facile courue trop vite, ou null. */
export function easyWarning(
  s: { easyPct: number; hardPct: number; avgHr: number | null },
  limits: (number | null)[],
): { tone: "attention" | "alerte"; text: string } | null {
  const [, z3, z4] = limits;
  const level = easyIntensity({ ...s, z4: z4 ?? null });
  const goal = z3 ? ` pour rester sous ${z3} bpm` : "";
  if (level === "juste") {
    const where = s.avgHr! < z4! ? `${s.avgHr} bpm de moyenne, sous ta zone 4` : `${s.avgHr} bpm de moyenne, juste au début de ta zone 4`;
    return {
      tone: "attention",
      text: `Un peu trop vite, sans plus : ${where} (à partir de ${z4}). Ralentis un peu la prochaine fois${goal}.`,
    };
  }
  if (level === "forte") {
    return {
      tone: "alerte",
      text: `Trop intense pour une séance facile : ${Math.round(s.hardPct)} % du temps en zones 4 et 5. Ralentis nettement la prochaine fois${goal}.`,
    };
  }
  return null;
}

type Curves = { d: number[]; t: number[]; hr: (number | null)[]; v: (number | null)[] };
type Half = { paceSPerKm: number; hr: number | null };

/** Première et seconde moitié (en distance) à partir de `fromS`, sans les arrêts. */
export function halves({ d, t, hr, v }: Curves, fromS = 0): [Half, Half] | null {
  const first = t.findIndex((x) => x >= fromS);
  if (first < 0 || t.length - first < 20) return null;
  const middle = (d[first] + d[d.length - 1]) / 2;
  const sums = [0, 1].map(() => ({ m: 0, s: 0, beats: 0, hrS: 0 }));
  for (let i = first + 1; i < t.length; i++) {
    const dt = t[i] - t[i - 1];
    const speed = v[i];
    // Arrêt, ou trou de plus d'une minute dans l'enregistrement.
    if (dt <= 0 || dt > 60 || speed == null || speed < 0.8) continue;
    const x = sums[d[i] <= middle ? 0 : 1];
    x.m += d[i] - d[i - 1];
    x.s += dt;
    const h = hr[i];
    if (h != null) {
      x.beats += h * dt;
      x.hrS += dt;
    }
  }
  if (sums.some((x) => x.m < 400)) return null;
  const [a, b] = sums.map((x) => ({ paceSPerKm: x.s / (x.m / 1000), hr: x.hrS > 0 ? x.beats / x.hrS : null }));
  return [a, b];
}

export type AnalysisInput = {
  run: {
    type: keyof typeof SESSION_LABELS;
    /** Fractionné reconnu à son nom, même enregistré comme footing. */
    intervals: boolean;
    distanceM: number;
    durationS: number;
    paceSPerKm: number | null;
    avgHr: number | null;
    elevationGainM: number | null;
    zones: ZoneTimes | null;
    curves: Curves | null;
  };
  /** Premier bpm des zones 2 à 5 ; vide si elles ne valent pas pour cette séance. */
  limits: (number | null)[];
  maxHr: number | null;
  /** Séance du plan rapprochée de cette course. */
  planned: { type: keyof typeof SESSION_LABELS; durationS: number | null; distanceM: number } | null;
  /** Footings précédents, pour comparer. */
  usual: { paceSPerKm: number; hr: number; count: number } | null;
  feeling: Feeling | null;
};

export type Analysis = {
  tone: Tone;
  title: string;
  points: { label: string; tone: Tone; text: string }[];
  advice: string;
};

/** Écarts en dessous desquels deux allures (part) ou deux fréquences (bpm) sont jugées proches. */
const SAME_PACE = 0.03;
const SAME_HR = 3;
/** Accélération au-delà de laquelle un footing n'est plus couru à allure égale. */
const SPEED_UP = 0.08;
/** Perte de vitesse à fréquence égale entre les deux moitiés : au-delà, le cœur « dérive ». */
const DRIFT = 0.05;
/** Dénivelé (m par km) à partir duquel l'allure ne se compare plus. */
const HILLY = 15;

export function analyseRun({ run, limits, maxHr, planned, usual, feeling }: AnalysisInput): Analysis {
  const points: Analysis["points"] = [];
  const race = run.type === "course";
  const hard = run.type === "fractionne" || run.intervals;
  const easy = !hard && (run.type === "footing" || run.type === "sortie_longue");
  const hilly = (run.elevationGainM ?? 0) / (run.distanceM / 1000 || 1) >= HILLY;

  if (planned) {
    const what = `${SESSION_LABELS[planned.type]} de ${sessionSize(planned.durationS, planned.distanceM)}`;
    const ratio = planned.durationS ? run.durationS / planned.durationS : run.distanceM / planned.distanceM;
    const done = planned.durationS ? formatDuration(run.durationS) : formatKm(run.distanceM);
    const verdict =
      ratio < 0.9
        ? "Un peu plus court que prévu : pas besoin de rattraper."
        : ratio > 1.15
          ? "Plus long que prévu : garde cette énergie pour la séance suivante."
          : "C’est ce qui était demandé.";
    points.push({ label: "Prévu", tone: ratio < 0.9 || ratio > 1.15 ? "info" : "ok", text: `${what}, tu as couru ${done}. ${verdict}` });
  }

  let warning: ReturnType<typeof easyWarning> = null;
  let middling = false;
  const z = run.zones;
  const total = z ? z.z1 + z.z2 + z.z3 + z.z4 + z.z5 : 0;
  if (z && total > 0) {
    const easyPct = ((z.z1 + z.z2) / total) * 100;
    const hardPct = ((z.z4 + z.z5) / total) * 100;
    if (easy) {
      warning = easyWarning({ easyPct, hardPct, avgHr: run.avgHr }, limits);
      middling = !warning && easyPct < EASY_PCT;
      points.push({
        label: "Intensité",
        tone: warning?.tone ?? (middling ? "attention" : "ok"),
        text:
          warning?.text ??
          (middling
            ? `${Math.round(easyPct)} % du temps en zones 1 et 2, le reste surtout en zone 3 : c’est un peu rapide pour une séance facile. Vise au moins ${EASY_PCT} %.`
            : `${Math.round(easyPct)} % du temps en zones 1 et 2 : c’est bien une séance facile.`),
      });
    } else if (hard) {
      points.push({
        label: "Intensité",
        tone: "info",
        text: `${formatDuration(z.z4 + z.z5)} en zones 4 et 5. Sur des efforts courts, la fréquence monte en retard : fie-toi surtout à l’allure.`,
      });
    } else if (race && run.avgHr && maxHr) {
      points.push({
        label: "Intensité",
        tone: "info",
        text: `${run.avgHr} bpm de moyenne, soit ${Math.round((run.avgHr / maxHr) * 100)} % de ta fréquence la plus haute (${maxHr}).`,
      });
    }
  }

  let fading = false;
  const split = hard || !run.curves ? null : halves(run.curves);
  if (split) {
    const [a, b] = split;
    const change = b.paceSPerKm / a.paceSPerKm - 1;
    const paces = `${formatPace(a.paceSPerKm)} puis ${formatPace(b.paceSPerKm)} /km`;
    fading = change > SAME_PACE && !hilly;
    const rushed = easy && change < -SPEED_UP;
    points.push({
      label: "Régularité",
      tone: hilly ? "info" : fading || rushed ? "attention" : "ok",
      text: `${paces} entre la première et la seconde moitié. ${
        hilly
          ? "Le parcours est vallonné : l’écart ne dit pas grand-chose."
          : fading
            ? "Tu as ralenti : le départ était sans doute un peu rapide."
            : rushed
              ? "Tu as nettement accéléré : sur une séance facile, garde la même allure jusqu’au bout."
              : change < -SAME_PACE
                ? "Seconde moitié plus rapide : c’est le bon sens."
                : "Allure régulière."
      }`,
    });
  }

  let drifting = false;
  // Sans les 8 premières minutes : la fréquence n'a pas encore rejoint l'effort.
  const late = easy && !hilly && run.curves && run.durationS >= 30 * 60 ? halves(run.curves, 480) : null;
  if (late?.[0].hr && late[1].hr) {
    const perBeat = late.map((h) => 1 / (h.paceSPerKm * h.hr!));
    const loss = 1 - perBeat[1] / perBeat[0];
    drifting = loss > DRIFT;
    points.push({
      label: "Endurance",
      tone: drifting ? "attention" : "ok",
      text: drifting
        ? `À effort égal, tu perds ${Math.round(loss * 100)} % de vitesse en seconde moitié (${Math.round(late[0].hr)} puis ${Math.round(late[1].hr)} bpm). Fatigue, chaleur ou départ trop rapide.`
        : `Ton cœur suit bien jusqu’au bout (${Math.round(late[0].hr)} puis ${Math.round(late[1].hr)} bpm).`,
    });
  }

  if (easy && usual && run.paceSPerKm && run.avgHr) {
    const pace = run.paceSPerKm / usual.paceSPerKm - 1;
    const faster = pace < -SAME_PACE;
    const slower = pace > SAME_PACE;
    const higher = run.avgHr - usual.hr > SAME_HR;
    const lower = usual.hr - run.avgHr > SAME_HR;
    const good = (faster && !higher) || (lower && !slower);
    const bad = (slower && !lower) || (higher && !faster);
    points.push({
      label: "Comparaison",
      tone: good ? "ok" : bad && !hilly ? "attention" : "info",
      text: `${formatPace(run.paceSPerKm)} /km à ${run.avgHr} bpm, contre ${formatPace(usual.paceSPerKm)} /km à ${Math.round(usual.hr)} bpm sur tes ${usual.count} footings précédents. ${
        good
          ? "Plus efficace que d’habitude : bon signe."
          : bad
            ? `Moins efficace que d’habitude${hilly ? ", mais le parcours est vallonné." : " : fatigue, sommeil, chaleur ou reprise. Une seule séance ne suffit pas pour conclure."}`
            : faster || slower
              ? "Allure et fréquence ont bougé ensemble : c’est logique."
              : "Proche de tes habitudes."
      }`,
    });
  }

  const felt = feeling && adviceFor(feeling, run.type);
  if (feeling && felt) {
    const effort = EFFORTS.find((e) => e.value === feeling.effort)?.label.toLowerCase() ?? "";
    const pain = PAINS.find((p) => p.value === feeling.pain)?.label.toLowerCase() ?? "";
    points.push({
      label: "Ressenti",
      tone: felt.tone,
      text: `Effort ${effort}${feeling.pain ? `, ${pain}${feeling.painArea ? ` (${feeling.painArea.toLowerCase()})` : ""}` : ", aucune douleur"}.`,
    });
  }

  // Une seule conclusion : le point le plus important d'abord.
  const end = (tone: Tone, title: string, advice: string): Analysis => ({ tone, title, points, advice });
  const below = limits[1] ? ` sous ${limits[1]} bpm` : " à une allure où tu peux parler";
  if (feeling && felt && feeling.pain > 0) return end(felt.tone, feeling.pain >= 2 ? "Douleur signalée" : "Gêne à surveiller", felt.text);
  if (race) {
    const { restDays, easyDays } = recoveryAfter(run.distanceM, true);
    const rest = restDays ? `${restDays} jour${restDays > 1 ? "s" : ""} sans courir, puis ` : "";
    return end("info", "Course terminée", `Pour bien récupérer : ${rest}pas de fractionné pendant ${easyDays} jours.`);
  }
  if (warning?.tone === "alerte") return end("alerte", "Trop intense", `Au prochain footing, reste${below}, quitte à marcher quelques instants.`);
  if (felt?.tone === "attention") return end("attention", "Ressentie comme dure", felt.text);
  if (warning) return end("attention", "Un peu trop vite", `Pars plus lentement et reste${below}, quitte à marcher quelques instants.`);
  if (hard) return end("ok", "Séance rythmée faite", "Garde la prochaine séance facile : c’est en récupérant que tu progresses.");
  if (middling) return end("attention", "Presque facile", `Ralentis encore un peu : reste${below} dès les premières minutes.`);
  if (drifting || fading) return end("attention", "Départ un peu rapide", "La prochaine fois, cours les 10 premières minutes plus lentement que tu n’en as envie.");
  if (!points.length) return end("info", "Pas assez de données", "Il manque les courbes ou la fréquence cardiaque de cette séance.");
  return end("ok", "Séance réussie", "Rien à changer : continue le plan comme prévu.");
}
