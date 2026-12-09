// Zones cardiaques et allures cibles, déduites des séances. Fonctions pures.
//
// L'API Garmin donne le temps passé dans chaque zone, mais pas les limites : on les retrouve en
// cherchant celles qui redonnent ces temps à partir des courbes de fréquence cardiaque.

export type ZoneTimes = { z1: number; z2: number; z3: number; z4: number; z5: number };
export type RunStreams = { t: number[]; hr: (number | null)[]; v: (number | null)[] };
export type Range = { from: number; to: number };

/** Intervalle maximal entre deux points : au-delà, c'est une pause. */
const MAX_GAP_S = 60;
const ORDER = ["z1", "z2", "z3", "z4", "z5"] as const;

/**
 * Limites entre les zones 1/2, 2/3, 3/4 et 4/5 (premier bpm de la zone du dessus), ou null pour
 * une limite que les séances ne permettent pas de situer.
 */
export function fitZoneLimits(runs: { streams: RunStreams; zones: ZoneTimes }[]): (number | null)[] {
  const data = runs.flatMap(({ streams: { t, hr }, zones }) => {
    const bySecond = new Map<number, number>();
    let total = 0;
    for (let i = 1; i < t.length; i++) {
      const h = hr[i];
      if (h === null || h === undefined) continue;
      const bpm = Math.round((h + (hr[i - 1] ?? h)) / 2);
      const s = Math.min(MAX_GAP_S, t[i] - t[i - 1]);
      bySecond.set(bpm, (bySecond.get(bpm) ?? 0) + s);
      total += s;
    }
    const zoneTotal = ORDER.reduce((a, k) => a + zones[k], 0);
    return total > 0 && zoneTotal > 0 ? [{ bySecond, total, zones, zoneTotal }] : [];
  });

  return [0, 1, 2, 3].map((k) => {
    const below = (z: ZoneTimes) => ORDER.slice(0, k + 1).reduce((a, key) => a + z[key], 0);
    // Seules les séances passées des deux côtés de la limite la renseignent.
    const useful = data.filter((r) => below(r.zones) > 30 && r.zoneTotal - below(r.zones) > 30);
    if (useful.length < 2) return null;
    let best = 0;
    let bestError = Infinity;
    for (let bpm = 90; bpm <= 210; bpm++) {
      let error = 0;
      for (const r of data) {
        let under = 0;
        for (const [h, s] of r.bySecond) if (h < bpm) under += s;
        error += Math.abs(under / r.total - below(r.zones) / r.zoneTotal) * r.zoneTotal;
      }
      if (error < bestError) [best, bestError] = [bpm, error];
    }
    return best;
  });
}

/** Allures (s/km) tenues entre deux fréquences, hors échauffement : moitié centrale du temps. */
export function paceBetween(streams: RunStreams[], minBpm: number, maxBpm: number): Range | null {
  const points: { pace: number; s: number }[] = [];
  for (const { t, hr, v } of streams) {
    for (let i = 1; i < t.length; i++) {
      const h = hr[i];
      const speed = v[i];
      // 8 min : le temps que la fréquence rejoigne l'effort. Sous 1,2 m/s : arrêt ou marche lente.
      if (t[i] < 480 || h == null || speed == null || speed < 1.2 || h < minBpm || h >= maxBpm) continue;
      points.push({ pace: 1000 / speed, s: Math.min(MAX_GAP_S, t[i] - t[i - 1]) });
    }
  }
  const total = points.reduce((a, p) => a + p.s, 0);
  if (total < 20 * 60) return null;
  points.sort((a, b) => a.pace - b.pace);
  const quantile = (q: number) => {
    let sum = 0;
    for (const p of points) if ((sum += p.s) >= total * q) return p.pace;
    return points[points.length - 1].pace;
  };
  return { from: round5(quantile(0.25)), to: round5(quantile(0.75)) };
}

const round5 = (s: number) => Math.round(s / 5) * 5;

export type Effort = { distanceM: number; durationS: number };

// Formules de Jack Daniels : coût en oxygène d'une vitesse (m/min), part de VO2max tenable t minutes.
const oxygen = (v: number) => -4.6 + 0.182258 * v + 0.000104 * v * v;
const sustainable = (min: number) =>
  0.8 + 0.1894393 * Math.exp(-0.012778 * min) + 0.2989558 * Math.exp(-0.1932605 * min);
const speedFor = (o: number) => (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (o + 4.6))) / (2 * 0.000104);

/** Allure soutenue (proche du seuil), d'après le meilleur effort. */
export function tempoPace(efforts: Effort[]): Range | null {
  const scores = efforts.map((e) => oxygen(e.distanceM / (e.durationS / 60)) / sustainable(e.durationS / 60));
  if (!scores.length) return null;
  const pace = 60000 / speedFor(Math.max(...scores) * 0.88);
  return { from: round5(pace), to: round5(pace + 20) };
}

/** Temps probable sur une distance (formule de Riegel) : du plus optimiste au plus prudent. */
export function predictTime(efforts: Effort[], distanceM: number): Range | null {
  const times = efforts.map((e) => e.durationS * (distanceM / e.distanceM) ** 1.06);
  return times.length ? { from: Math.min(...times), to: Math.max(...times) } : null;
}
