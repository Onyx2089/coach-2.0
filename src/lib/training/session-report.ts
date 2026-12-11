// Compte rendu d'une séance par des règles fixes, sans IA. Fonctions pures.
import { formatDuration, formatKm, formatPace } from "../format";
import { EASY_PCT, easyWarning, halves, type Curves } from "./analysis";
import { adviceFor, EFFORTS, PAINS, type Feeling } from "./feeling";
import { SESSION_LABELS, sessionSize } from "./labels";
import { recoveryAfter } from "./races";
import { predictTime, type Range, type ZoneTimes } from "./zones";

export type Tone = "ok" | "attention" | "alerte" | "info";
type RunType = keyof typeof SESSION_LABELS;

export type ReportRun = {
  type: RunType;
  /** Fractionné reconnu à son nom, même enregistré comme footing. */
  intervals: boolean;
  /** Heure de départ à Paris (0 à 23). */
  hour: number;
  distanceM: number;
  durationS: number;
  /** Temps d'arrêt (s). */
  stoppedS: number;
  paceSPerKm: number | null;
  avgHr: number | null;
  maxHr: number | null;
  elevationGainM: number | null;
  cadence: number | null;
  strideCm: number | null;
  /** Effet d'entraînement de Garmin, de 0 à 5. */
  aerobicEffect: number | null;
  anaerobicEffect: number | null;
  load: number | null;
  calories: number | null;
  waterMl: number | null;
  zones: ZoneTimes | null;
  curves: (Curves & { el: (number | null)[] }) | null;
  splits: { km: number; distanceM: number; paceSPerKm: number; avgHr: number | null; elevGainM: number }[];
};

export type ReportInput = {
  run: ReportRun;
  /** Premier bpm des zones 2 à 5 ; vide si elles ne valent pas pour cette séance. */
  limits: (number | null)[];
  maxHr: number | null;
  easyPace: Range | null;
  /** Séance du plan rapprochée de cette course. */
  planned: { type: RunType; durationS: number | null; distanceM: number } | null;
  /** Valeurs habituelles des footings précédents. */
  usual: { paceSPerKm: number; hr: number; count: number; cadence: number | null; strideCm: number | null; load: number | null } | null;
  /** Dernière séance du même genre et de distance proche. */
  similar: { date: string; distanceM: number; paceSPerKm: number; hr: number } | null;
  /** Séance précédente. */
  previous: { days: number; type: RunType; durationS: number } | null;
  week: { runs: number; doneS: number; plannedS: number | null };
  /** Temps couru sur 7 jours (cette séance comprise), et moyenne par semaine des 4 semaines d'avant. */
  volume: { lastS: number; usualS: number };
  /** Plus longue séance des 30 jours précédents (s). */
  longestS: number;
  mainRace: { name: string; distanceM: number } | null;
  feeling: Feeling | null;
  /** Prochaine séance du plan, seulement pour la dernière course. */
  next: { date: string; type: RunType; size: string; bpm: string | null; pace: string | null } | null;
};

export type Phase = { label: string; paceSPerKm: number; hr: number | null; climbM: number };

export type SessionReport = {
  tone: Tone;
  title: string;
  summary: string;
  good: string[];
  improve: string[];
  advice: string;
  /** Repères de la prochaine séance du plan, sinon de la prochaine du même genre. */
  targets: { label: string; value: string }[];
  phases: Phase[];
  details: { label: string; tone: Tone; lines: string[] }[];
};

/** Écarts en dessous desquels deux allures (part) ou deux fréquences (bpm) sont jugées proches. */
const SAME_PACE = 0.03;
const SAME_HR = 3;
/** Écart d'allure entre départ, milieu et fin au-delà duquel une séance n'est plus régulière. */
const UNEVEN = 0.06;
/** Accélération au-delà de laquelle un footing n'est plus couru à allure égale. */
const SPEED_UP = 0.08;
/** Perte de vitesse à fréquence égale entre les deux moitiés : au-delà, le cœur « dérive ». */
const DRIFT = 0.05;
/** Dénivelé (m par km) à partir duquel l'allure ne se compare plus. */
const HILLY = 15;
/** Montée (m) à partir de laquelle un km est signalé. */
const CLIMB = 10;
/** La limite est dépassée quand la fréquence y reste au moins ce temps (s) : un pic isolé ne compte pas. */
const HELD_S = 30;
/** Dépassement en début de séance (s) : le départ était trop rapide. */
const EARLY_S = 5 * 60;
/** Hausse du volume sur 7 jours à partir de laquelle on prévient, et volume habituel minimal (s). */
const VOLUME_UP = 1.5;
const VOLUME_MIN_S = 1800;
const MAX_POINTS = 3;

const pct = (x: number) => `${Math.round(x)} %`;
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
const decimal = (x: number) => x.toFixed(1).replace(".", ",");

/** 71 → « 1 min 11 », 45 → « 45 s » */
function minSec(s: number): string {
  const total = Math.round(s);
  const [m, rest] = [Math.floor(total / 60), total % 60];
  return m ? `${m} min${rest ? ` ${String(rest).padStart(2, "0")}` : ""}` : `${rest} s`;
}

/** 151 → « 150 ml », 1240 → « 1,2 L » */
const formatWater = (ml: number) => (ml >= 1000 ? `${decimal(ml / 1000)} L` : `${Math.round(ml / 50) * 50} ml`);

/** Premier moment (s) où la fréquence atteint `bpm` et y reste. */
export function crossing({ t, hr }: Curves, bpm: number): number | null {
  for (let i = 0; i < t.length; i++) {
    let j = i;
    while (j < t.length && (hr[j] ?? 0) >= bpm) {
      if (t[j] - t[i] >= HELD_S) return t[i];
      j++;
    }
    i = j;
  }
  return null;
}

/** Départ, milieu et fin, en trois parts égales de distance. */
export function phasesOf({ d, t, hr, v, el }: NonNullable<ReportRun["curves"]>): Phase[] {
  const [start, end] = [d[0], d[d.length - 1]];
  if (d.length < 30 || end - start < 1500) return [];
  const sums = [0, 1, 2].map(() => ({ m: 0, s: 0, beats: 0, hrS: 0, climb: 0 }));
  let anchor = el[0];
  for (let i = 1; i < t.length; i++) {
    const x = sums[Math.min(2, Math.floor(((d[i] - start) / (end - start)) * 3))];
    const height = el[i];
    // Variations de moins de 1,5 m ignorées : bruit de l'altimètre.
    if (height != null && (anchor == null || Math.abs(height - anchor) >= 1.5)) {
      if (anchor != null && height > anchor) x.climb += height - anchor;
      anchor = height;
    }
    const dt = t[i] - t[i - 1];
    const speed = v[i];
    if (dt <= 0 || dt > 60 || speed == null || speed < 0.8) continue;
    x.m += d[i] - d[i - 1];
    x.s += dt;
    const h = hr[i];
    if (h != null) {
      x.beats += h * dt;
      x.hrS += dt;
    }
  }
  if (sums.some((x) => x.m < 200)) return [];
  return sums.map((x, i) => ({
    label: ["Départ", "Milieu", "Fin"][i],
    paceSPerKm: x.s / (x.m / 1000),
    hr: x.hrS ? Math.round(x.beats / x.hrS) : null,
    climbM: Math.round(x.climb),
  }));
}

/** Allure moyenne (s/km) des `seconds` secondes les plus rapides, mises bout à bout. */
export function fastestPace({ t, v }: Curves, seconds: number): number | null {
  const points = t
    .flatMap((x, i) => {
      const speed = v[i];
      return i && speed ? [{ speed, s: Math.min(60, Math.max(0, x - t[i - 1])) }] : [];
    })
    .sort((a, b) => b.speed - a.speed);
  let s = 0;
  let m = 0;
  for (const p of points) {
    s += p.s;
    m += p.speed * p.s;
    if (s >= seconds) return 1000 / (m / s);
  }
  return null;
}

/** Échelle de l'effet d'entraînement de Garmin : sous chaque seuil, ce que la séance apporte. */
const AEROBIC: [number, string][] = [
  [1, "presque aucun effet : séance de récupération"],
  [2, "effet léger : elle aide surtout à récupérer"],
  [3, "elle entretient ton endurance"],
  [4, "elle améliore ton endurance"],
  [5, "elle l’améliore beaucoup, mais demande du repos"],
  [Infinity, "effort maximal : repose-toi bien"],
];

const dayFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const dayLabel = (ymd: string) => dayFmt.format(new Date(`${ymd}T12:00:00Z`));

export function reportOf(input: ReportInput): SessionReport {
  const { run, limits, maxHr, easyPace, planned, usual, similar, previous, week, volume, longestS, mainRace, feeling, next } = input;
  const { curves } = run;
  const race = run.type === "course";
  const hard = run.type === "fractionne" || (run.intervals && !race);
  const easy = !hard && (run.type === "footing" || run.type === "sortie_longue");
  const hilly = (run.elevationGainM ?? 0) / (run.distanceM / 1000 || 1) >= HILLY;
  const [, z3, z4] = limits;

  const good: string[] = [];
  const improve: string[] = [];
  const details: SessionReport["details"] = [];
  const add = (label: string, tone: Tone, lines: (string | false | null | undefined | 0)[]) => {
    const kept = lines.filter((l): l is string => Boolean(l));
    if (kept.length) details.push({ label, tone, lines: kept });
  };

  // Prévu
  const ratio = planned && (planned.durationS ? run.durationS / planned.durationS : run.distanceM / planned.distanceM);
  const short = ratio !== null && ratio < 0.9;
  const long = ratio !== null && ratio > 1.15;
  const asked = planned && sessionSize(planned.durationS, planned.distanceM);
  const done = planned?.durationS === null ? formatKm(run.distanceM) : formatDuration(run.durationS);
  if (planned) {
    add("Prévu", short || long ? "info" : "ok", [
      `${SESSION_LABELS[planned.type]} de ${asked}, tu as couru ${done}.`,
      short
        ? "Plus court que prévu : ne cherche pas à rattraper."
        : long
          ? "Plus long que prévu : garde cette énergie pour la séance suivante."
          : "C’est ce qui était demandé.",
    ]);
  }

  // Cœur
  const z = run.zones;
  const total = z ? z.z1 + z.z2 + z.z3 + z.z4 + z.z5 : 0;
  const share = z && total > 0 ? { easy: ((z.z1 + z.z2) / total) * 100, hard: ((z.z4 + z.z5) / total) * 100 } : null;
  const overPct = share ? 100 - Math.round(share.easy) : 0;
  const warning = easy && share ? easyWarning({ easyPct: share.easy, hardPct: share.hard, avgHr: run.avgHr }, limits) : null;
  const middling = Boolean(easy && share && !warning && share.easy < EASY_PCT);
  const tooFast = Boolean(warning) || middling;
  const overEasy = easy && curves && z3 ? crossing(curves, z3) : null;
  const overHard = easy && curves && z4 ? crossing(curves, z4) : null;
  const early = tooFast && overEasy !== null && overEasy < EARLY_S;

  // Sans les 8 premières minutes : la fréquence n'a pas encore rejoint l'effort.
  const late = easy && !hilly && curves && run.durationS >= 30 * 60 ? halves(curves, 480) : null;
  let loss: number | null = null;
  let beats = "";
  if (late?.[0].hr && late[1].hr) {
    const [a, b] = late.map((h) => 1 / (h.paceSPerKm * h.hr!));
    loss = 1 - b / a;
    beats = `${Math.round(late[0].hr)} puis ${Math.round(late[1].hr)} bpm`;
  }
  const drifting = loss !== null && loss > DRIFT;
  const steady = loss !== null && !drifting && Math.abs(late![1].hr! - late![0].hr!) <= SAME_HR;

  let peak: string | null = null;
  if (run.maxHr) {
    let at = -1;
    curves?.hr.forEach((h, i) => {
      if (h !== null && (at < 0 || h > curves.hr[at]!)) at = i;
    });
    const where = curves && at >= 0 ? `, vers ${formatKm(curves.d[at])}` : "";
    peak = `Pic à ${run.maxHr} bpm${where}${maxHr ? `, soit ${pct((run.maxHr / maxHr) * 100)} de ton maximum connu (${maxHr})` : ""}.`;
  }
  add("Cœur", warning?.tone ?? (middling || drifting ? "attention" : easy && share ? "ok" : "info"), [
    warning?.text,
    share && middling && `${pct(share.easy)} du temps en zones 1 et 2, le reste surtout en zone 3. Vise au moins ${EASY_PCT} %.`,
    share && easy && !tooFast && `${pct(share.easy)} du temps en zones 1 et 2 : c’est bien une séance facile.`,
    hard && z && `${formatDuration(z.z4 + z.z5)} en zones 4 et 5. Sur des efforts courts, la fréquence monte en retard : fie-toi surtout à l’allure.`,
    race && run.avgHr && maxHr && `${run.avgHr} bpm de moyenne, soit ${pct((run.avgHr / maxHr) * 100)} de ton maximum connu (${maxHr}).`,
    overEasy !== null &&
      `Limite facile (${z3} bpm) dépassée pour la première fois après ${minSec(overEasy)}${overHard !== null ? `, et zone 4 (${z4} bpm) atteinte après ${minSec(overHard)}` : ""}.`,
    tooFast && z && `Au total, ${formatDuration(z.z3 + z.z4 + z.z5)} au-dessus de ta limite facile, sur ${formatDuration(total)}.`,
    loss !== null &&
      (drifting
        ? `À effort égal, tu perds ${pct(loss * 100)} de vitesse en seconde moitié (${beats}) : fatigue, chaleur ou départ trop rapide.`
        : steady
          ? `Ton cœur reste stable en seconde moitié (${beats}).`
          : `Ta fréquence a changé avec ton allure (${beats}) : pas de signe de fatigue.`),
    peak,
  ]);

  // Déroulé
  const phases = curves ? phasesOf(curves) : [];
  const full = run.splits.filter((s) => s.distanceM >= 900);
  const best = (list: typeof full, better: (a: (typeof full)[number], b: (typeof full)[number]) => boolean) =>
    list.length > 1 ? list.reduce((a, s) => (better(s, a) ? s : a)) : null;
  const fastest = best(full, (a, b) => a.paceSPerKm < b.paceSPerKm);
  const slowest = best(full, (a, b) => a.paceSPerKm > b.paceSPerKm);
  const toughest = best(full.filter((s) => s.avgHr !== null), (a, b) => a.avgHr! > b.avgHr!);
  const climb = best(full.filter((s) => s.elevGainM >= CLIMB), (a, b) => a.elevGainM > b.elevGainM) ?? full.find((s) => s.elevGainM >= CLIMB) ?? null;
  const firstKm = full.find((s) => s.km === 1);
  const startClimb = firstKm && firstKm.elevGainM >= CLIMB ? firstKm : null;
  const last = full.length > 2 ? full[full.length - 1] : null;
  const quick = hard && curves ? fastestPace(curves, 300) : null;

  const split = hard || !curves ? null : halves(curves);
  const change = split ? split[1].paceSPerKm / split[0].paceSPerKm - 1 : 0;
  const paces = split ? `${formatPace(split[0].paceSPerKm)} puis ${formatPace(split[1].paceSPerKm)} /km` : "";
  const fading = change > SAME_PACE && !hilly;
  const rushed = easy && change < -SPEED_UP && !hilly;
  const phasePaces = phases.map((p) => p.paceSPerKm);
  const spread = phases.length ? { from: Math.min(...phasePaces), to: Math.max(...phasePaces) } : null;
  const uneven = Boolean(spread && spread.to / spread.from - 1 > UNEVEN && Math.abs(change) <= SAME_PACE && !hilly);
  const range = spread ? `de ${formatPace(spread.from)} à ${formatPace(spread.to)} /km` : "";
  const verdict = hilly
    ? "Le parcours est vallonné : l’écart ne dit pas grand-chose."
    : fading
      ? "Tu as ralenti : le départ était sans doute un peu rapide."
      : rushed
        ? "Tu as nettement accéléré : sur une séance facile, garde la même allure jusqu’au bout."
        : change < -SAME_PACE
          ? "Seconde moitié plus rapide : c’est le bon sens."
          : uneven
            ? `Les deux moitiés se valent, mais ton allure a varié en route, ${range}.`
            : "Allure régulière.";
  add("Déroulé", fading || rushed ? "attention" : "info", [
    split && `Première puis seconde moitié : ${paces}. ${verdict}`,
    quick && `Tes 5 minutes les plus rapides, mises bout à bout : environ ${formatPace(quick)} /km.`,
    fastest && slowest && slowest.paceSPerKm - fastest.paceSPerKm >= 3 && `Km le plus rapide : le ${fastest.km}, en ${formatPace(fastest.paceSPerKm)}. Le plus lent : le ${slowest.km}, en ${formatPace(slowest.paceSPerKm)}.`,
    toughest && `Km le plus dur pour ton cœur : le ${toughest.km}, à ${toughest.avgHr} bpm de moyenne.`,
    climb && `Plus grosse montée : le km ${climb.km} (+${climb.elevGainM} m), couru à ${formatPace(climb.paceSPerKm)}${climb.avgHr ? ` et ${climb.avgHr} bpm` : ""}.`,
    race && last && run.paceSPerKm && `Dernier km complet en ${formatPace(last.paceSPerKm)}, pour une moyenne de ${formatPace(run.paceSPerKm)} /km.`,
    run.stoppedS >= 30 && `Environ ${minSec(run.stoppedS)} d’arrêt.`,
  ]);

  // Foulée
  const heavy = Boolean(easy && run.cadence && usual?.cadence && run.cadence - usual.cadence <= -5 && run.paceSPerKm && run.paceSPerKm <= usual.paceSPerKm * (1 + SAME_PACE));
  if (run.cadence) {
    add("Foulée", heavy ? "attention" : "info", [
      `${run.cadence} pas par minute${run.strideCm ? `, des pas de ${Math.round(run.strideCm)} cm` : ""}.`,
      usual?.cadence && `D’habitude en footing : ${Math.round(usual.cadence)} pas par minute${usual.strideCm ? ` et ${Math.round(usual.strideCm)} cm` : ""}.`,
      heavy
        ? "Cadence plus basse que d’habitude à une allure au moins aussi rapide : souvent un signe de fatigue."
        : easy &&
          run.cadence < 160 &&
          `À allure lente, une cadence basse est normale. Dans les montées, essaie des pas plus courts et plus rapprochés (vers ${Math.round(run.cadence * 1.05)}).`,
    ]);
  }

  // Effet de la séance
  const effect = run.aerobicEffect;
  const loadRatio = run.load && usual?.load ? run.load / usual.load : null;
  add("Effet de la séance", "info", [
    effect !== null && `Effet d’entraînement Garmin : ${decimal(effect)} sur 5, ${AEROBIC.find(([top]) => effect < top)![1]}.`,
    run.anaerobicEffect !== null && run.anaerobicEffect >= 1 && `Effet sur les efforts intenses : ${decimal(run.anaerobicEffect)} sur 5.`,
    run.load &&
      `Charge : ${Math.round(run.load)}${
        loadRatio && usual?.load
          ? `, contre ${Math.round(usual.load)} pour un footing habituel. ${loadRatio > 1.3 ? "Séance plus exigeante que d’habitude." : loadRatio < 0.75 ? "Séance plus légère que d’habitude." : "Dans tes habitudes."}`
          : "."
      }`,
    run.calories && `Environ ${Math.round(run.calories)} kcal dépensées${run.waterMl ? ` et ${formatWater(run.waterMl)} d’eau perdue` : ""}.`,
  ]);

  // Comparaison
  const compare = (ref: { paceSPerKm: number; hr: number }) => {
    const pace = run.paceSPerKm! / ref.paceSPerKm - 1;
    const gap = run.avgHr! - ref.hr;
    const [faster, slower, higher, calmer] = [pace < -SAME_PACE, pace > SAME_PACE, gap > SAME_HR, gap < -SAME_HR];
    if ((faster && !higher) || (calmer && !slower)) return "mieux";
    if ((slower && !calmer) || (higher && !faster)) return "moins";
    return faster || slower ? "ensemble" : "pareil";
  };
  const VERDICT = {
    mieux: "Plus efficace que d’habitude : bon signe.",
    moins: hilly
      ? "Moins efficace que d’habitude, mais le parcours est vallonné."
      : "Moins efficace que d’habitude : fatigue, sommeil, chaleur ou reprise. Une seule séance ne suffit pas pour conclure.",
    ensemble: "Allure et fréquence ont bougé ensemble : c’est logique.",
    pareil: "Proche de tes habitudes.",
  };
  const comparable = easy && run.paceSPerKm && run.avgHr;
  const now = comparable ? `${formatPace(run.paceSPerKm!)} /km à ${run.avgHr} bpm` : "";
  const habit = usual ? `${formatPace(usual.paceSPerKm)} /km à ${Math.round(usual.hr)} bpm` : "";
  const level = comparable && usual ? compare(usual) : null;
  if (comparable) {
    add("Comparaison", level === "mieux" ? "ok" : level === "moins" && !hilly ? "attention" : "info", [
      level && usual && `${now}, contre ${habit} sur tes ${usual.count} footings précédents. ${VERDICT[level]}`,
      similar && `Dernière sortie semblable, ${dayLabel(similar.date)} : ${formatKm(similar.distanceM)} à ${formatPace(similar.paceSPerKm)} /km et ${Math.round(similar.hr)} bpm.`,
    ]);
  }
  const gained = race && similar && run.paceSPerKm ? Math.round(similar.paceSPerKm - run.paceSPerKm) : 0;
  if (race && similar && run.paceSPerKm) {
    add("Comparaison", gained > 0 ? "ok" : "info", [
      `Ta course précédente sur une distance proche, ${dayLabel(similar.date)} : ${formatKm(similar.distanceM)} à ${formatPace(similar.paceSPerKm)} /km. ${
        Math.abs(gained) < 3 ? "Allure presque identique." : `Cette fois, ${Math.abs(gained)} s par km ${gained > 0 ? "plus vite" : "plus lentement"}.`
      }`,
    ]);
  }
  const equivalent =
    race && mainRace && run.distanceM >= 4500 && mainRace.distanceM > run.distanceM * 1.1 ? predictTime([run], mainRace.distanceM) : null;
  if (equivalent && mainRace) {
    add("Pour ton objectif", "info", [
      `À ce niveau, « ${mainRace.name} » (${formatKm(mainRace.distanceM)}) se courrait en environ ${formatDuration(equivalent.from)}.`,
      "C’est une estimation : elle suppose que tu as fait tes sorties longues.",
    ]);
  }

  // Contexte
  const knownVolume = volume.usualS >= VOLUME_MIN_S;
  const surge = knownVolume && volume.lastS > volume.usualS * VOLUME_UP;
  const before = previous && `${SESSION_LABELS[previous.type].toLowerCase()}, ${formatDuration(previous.durationS)}`;
  add("Contexte", surge ? "attention" : "info", [
    `${week.runs === 1 ? "Première" : `${week.runs}e`} séance de la semaine : ${formatDuration(week.doneS)} en tout${week.plannedS ? `, sur ${formatDuration(week.plannedS)} prévues` : ""}.`,
    previous &&
      (previous.days === 0
        ? `Deuxième séance du jour (avant : ${before}).`
        : `${previous.days === 1 ? "Courue le lendemain de" : `Courue ${plural(previous.days, "jour")} après`} ta séance précédente (${before}).`),
    knownVolume &&
      `Sur 7 jours : ${formatDuration(volume.lastS)}, contre ${formatDuration(volume.usualS)} par semaine sur les 4 semaines d’avant.${surge ? " La hausse est forte : garde les prochains jours faciles." : ""}`,
    (run.hour >= 22 || run.hour < 5) && "Séance de nuit : elle peut gêner ton sommeil, donc ta récupération.",
  ]);

  // Ressenti
  const felt = feeling && adviceFor(feeling, run.type);
  const effort = EFFORTS.find((e) => e.value === feeling?.effort)?.label.toLowerCase();
  const area = feeling?.painArea ? ` (${feeling.painArea.toLowerCase()})` : "";
  const contrast = Boolean(feeling && feeling.effort <= 2 && warning);
  if (feeling && felt) {
    const pain = PAINS.find((p) => p.value === feeling.pain)?.label.toLowerCase();
    add("Ressenti", contrast && felt.tone === "ok" ? "attention" : felt.tone, [
      `Effort ${effort}, ${feeling.pain ? `${pain}${area}` : "aucune douleur"}.`,
      contrast && "Ton cœur travaillait pourtant plus que tu ne le sentais : en footing, fie-toi à la fréquence. Vérifie aussi que ta montre est bien serrée.",
    ]);
  }

  // Points à améliorer, puis points forts : le plus important d'abord.
  if (feeling?.pain) improve.push(`${feeling.pain >= 2 ? "Douleur" : "Gêne"} signalée${area}.`);
  if (early) {
    improve.push(
      `Départ trop rapide${startClimb ? `, dans la montée du premier km (+${startClimb.elevGainM} m)` : ""} : ${z3} bpm dépassés après ${minSec(overEasy!)}.`,
    );
  } else if (tooFast) improve.push(`Trop de temps au-dessus de ta limite facile : ${overPct} % de la séance.`);
  if (surge) improve.push(`Volume en forte hausse : ${formatDuration(volume.lastS)} sur 7 jours, contre ${formatDuration(volume.usualS)} d’habitude.`);
  if (drifting) improve.push(`Endurance : ${pct(loss! * 100)} de vitesse perdue en seconde moitié, à effort égal.`);
  if (split && fading) improve.push(`Allure en baisse : ${paces} entre les deux moitiés.`);
  if (split && rushed) improve.push(`Allure qui s’emballe : ${paces} entre les deux moitiés.`);
  if (level === "moins" && !hilly) improve.push(`Moins efficace que d’habitude : ${now}, contre ${habit}.`);
  if (short) improve.push(`Séance plus courte que prévu : ${done} sur ${asked}.`);
  if (long) improve.push(`Séance plus longue que prévu : ${done} au lieu de ${asked}.`);
  if (heavy) improve.push(`Cadence plus basse que d’habitude : ${run.cadence} pas par minute.`);

  if (longestS > 0 && run.durationS > longestS * 1.05) good.push(`Ta plus longue séance depuis 30 jours : ${formatDuration(run.durationS)}.`);
  if (easy && share && !tooFast) good.push(`Vraie séance facile : ${pct(share.easy)} du temps en zones 1 et 2.`);
  if (race && last && run.paceSPerKm && last.paceSPerKm < run.paceSPerKm * (1 - SAME_PACE)) good.push(`Belle fin de course : dernier km complet en ${formatPace(last.paceSPerKm)}.`);
  if (quick) good.push(`Passages rapides autour de ${formatPace(quick)} /km.`);
  if (gained >= 3) good.push(`Plus rapide que ta course précédente : ${gained} s par km gagnées.`);
  if (level === "mieux") good.push(`Plus efficace que d’habitude : ${now}, contre ${habit}.`);
  if (planned && !short && !long) good.push(`Séance faite comme prévu : ${done} sur ${asked}.`);
  if (split && !fading && !rushed && !uneven && !hilly) good.push(change < -SAME_PACE ? `Seconde moitié plus rapide : ${paces}.` : `Allure régulière : ${paces}.`);
  if (steady) good.push(`Cœur stable en seconde moitié : ${beats}.`);
  if (feeling && !feeling.pain && feeling.effort <= 2 && easy && !tooFast) good.push("Séance ressentie comme facile, sans douleur.");
  if (!good.length) good.push("Séance faite : c’est la régularité qui fait progresser.");

  // Résumé
  const name = run.intervals && !race ? "Séance rythmée" : SESSION_LABELS[run.type];
  const heart = run.avgHr ? ` et ${run.avgHr} bpm de moyenne` : "";
  const pace = run.paceSPerKm ? `${formatPace(run.paceSPerKm)} /km` : null;
  const summary = [
    race
      ? `Course de ${formatKm(run.distanceM)} en ${formatDuration(run.durationS)}${pace ? `, soit ${pace}` : ""}${heart}.`
      : `${name} de ${formatDuration(run.durationS)}${short || long ? `, pour ${asked} prévues` : planned ? ", comme prévu" : ""} : ${formatKm(run.distanceM)}${pace ? ` à ${pace}` : ""}${heart}.`,
    climb && !hard && `Le km ${climb.km} montait de ${climb.elevGainM} m et tu l’as couru à ${formatPace(climb.paceSPerKm)}.`,
    easy &&
      share &&
      (early
        ? `Ta fréquence a dépassé ${z3} bpm après ${minSec(overEasy!)}${overHard !== null ? `, puis ${z4} après ${minSec(overHard)}` : ""} : ${overPct} % de la séance s’est passée au-dessus de ta limite facile.`
        : tooFast
          ? `${overPct} % de la séance s’est passée au-dessus de ta limite facile.`
          : `Ton cœur a passé ${pct(share.easy)} du temps en zones 1 et 2 : c’est le but d’une séance facile.`),
    quick && `Tes passages rapides tournaient autour de ${formatPace(quick)} /km.`,
    split &&
      !hilly &&
      (uneven
        ? `Ton allure a varié en route, ${range}.`
        : `${fading ? "Tu as ralenti en seconde moitié" : change < -SAME_PACE ? "Tu as accéléré en seconde moitié" : "Ton allure est restée régulière"} (${paces}).`),
    feeling && (contrast ? `Pourtant, tu as noté l’effort « ${effort} ».` : `Tu as noté l’effort « ${effort} ».`),
  ]
    .filter(Boolean)
    .join(" ");

  // Conclusion : un seul conseil, le plus important.
  const below = z3 ? ` sous ${z3} bpm` : " à une allure où tu peux parler";
  const slower = startClimb ? "Commence sur du plat, ou marche dans la première montée, et" : "Pars plus lentement et";
  const conclude = (): [Tone, string, string] => {
    if (feeling && felt && feeling.pain > 0) return [felt.tone, feeling.pain >= 2 ? "Douleur signalée" : "Gêne à surveiller", felt.text];
    if (race) {
      const { restDays, easyDays } = recoveryAfter(run.distanceM, true);
      const rest = restDays ? `${plural(restDays, "jour")} sans courir, puis ` : "";
      return ["info", "Course terminée", `Pour bien récupérer : ${rest}pas de fractionné pendant ${easyDays} jours.`];
    }
    if (warning?.tone === "alerte") return ["alerte", "Trop intense", `${slower} reste${below}, quitte à marcher quelques instants.`];
    if (felt?.tone === "attention") return ["attention", "Ressentie comme dure", felt.text];
    if (warning) return ["attention", "Un peu trop vite", `${slower} reste${below}, quitte à marcher quelques instants.`];
    if (hard) return ["ok", "Séance rythmée faite", "Garde la prochaine séance facile : c’est en récupérant que tu progresses."];
    if (middling) return ["attention", "Presque facile", `${early ? `${slower} reste` : "Ralentis encore un peu : reste"}${below} dès les premières minutes.`];
    if (drifting || fading) return ["attention", "Départ un peu rapide", "Cours les 10 premières minutes plus lentement que tu n’en as envie."];
    if (!share && !split) return ["info", "Données incomplètes", "Il manque les courbes ou la fréquence cardiaque de cette séance."];
    return ["ok", "Séance réussie", "Rien à changer : continue le plan comme prévu."];
  };
  const [tone, title, advice] = conclude();

  // Pas de repères après une vraie douleur : le conseil est de ne pas courir.
  const targets: SessionReport["targets"] = [];
  if (!feeling || feeling.pain < 2) {
    if (next) targets.push({ label: "Quand", value: dayLabel(next.date) }, { label: "Séance", value: `${SESSION_LABELS[next.type]} ${next.size}` });
    const bpm = next ? next.bpm : easy && z3 ? `sous ${z3} bpm` : null;
    if (bpm) targets.push({ label: "Cœur", value: bpm });
    const nextEasy = next ? next.type === "footing" || next.type === "sortie_longue" : easy;
    if (nextEasy && easyPace) {
      // Courue trop vite à une allure déjà lente : on part encore plus lentement.
      const from = Math.max(easyPace.to, easy && tooFast && run.paceSPerKm ? run.paceSPerKm + 15 : 0);
      targets.push({ label: "Départ", value: `${formatPace(Math.round(from / 5) * 5)} /km ou plus lentement` });
    } else if (next?.pace) targets.push({ label: "Allure", value: next.pace });
  }

  return { tone, title, summary, good: good.slice(0, MAX_POINTS), improve: improve.slice(0, MAX_POINTS), advice, targets, phases, details };
}
