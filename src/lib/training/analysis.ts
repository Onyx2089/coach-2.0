// Intensité et régularité d'une séance, par des règles fixes. Fonctions pures.

/** Part du temps en zones 4 et 5 (%) au-delà de laquelle une séance facile ne l'est plus. */
const HARD_PCT = 30;
/** Part du temps en zones 1 et 2 (%) visée en séance facile, comme sur l'écran Zones. */
export const EASY_PCT = 80;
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

export type Curves = { d: number[]; t: number[]; hr: (number | null)[]; v: (number | null)[] };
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
