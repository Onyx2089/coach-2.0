// Transforme le détail d'une activité Garmin (/activity-service/activity/{id}/details)
// en ce qu'on stocke : splits km par km, courbes sous-échantillonnées, tracé encodé.
// Pur (pas d'accès base ni réseau) : testable à part.

export type GarminDetails = {
  metricDescriptors?: { metricsIndex: number; key: string }[];
  activityDetailMetrics?: { metrics: (number | null)[] }[];
  geoPolylineDTO?: { polyline?: { lat?: number; lon?: number; valid?: boolean }[] } | null;
};

export type KmSplit = {
  km: number;
  /** 1000, sauf le dernier morceau. */
  distanceM: number;
  durationS: number;
  avgHr: number | null;
  elevGainM: number;
  elevLossM: number;
};

export type Streams = { d: number[]; t: number[]; hr: (number | null)[]; v: (number | null)[]; el: (number | null)[] };

export type ParsedDetails = { splits: KmSplit[]; streams: Streams | Record<string, never>; polyline: string | null };

type Sample = { t: number; d: number; hr: number | null; el: number | null };

const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
const r1 = (x: number) => Math.round(x * 10) / 10;

export function parseDetails(raw: GarminDetails, targetPoints = 300): ParsedDetails {
  const idx = new Map((raw.metricDescriptors ?? []).map((m) => [m.key, m.metricsIndex]));
  const at = (row: (number | null)[], key: string) => {
    const i = idx.get(key);
    return i === undefined ? null : num(row[i]);
  };

  const samples: Sample[] = [];
  for (const { metrics } of raw.activityDetailMetrics ?? []) {
    const t = at(metrics, "sumDuration") ?? at(metrics, "sumElapsedDuration");
    const d = at(metrics, "sumDistance");
    if (t === null || d === null) continue;
    samples.push({
      t,
      d,
      hr: at(metrics, "directHeartRate"),
      el: at(metrics, "directCorrectedElevation") ?? at(metrics, "directElevation"),
    });
  }
  samples.sort((a, b) => a.t - b.t);

  return {
    splits: kmSplits(samples),
    streams: samples.length >= 2 ? downsample(samples, targetPoints) : {},
    polyline: encodePolyline(
      (raw.geoPolylineDTO?.polyline ?? [])
        .filter((p) => p.valid !== false && num(p.lat) !== null && num(p.lon) !== null)
        .map((p) => [p.lat!, p.lon!] as [number, number]),
    ),
  };
}

const ELEV_STEP = 1.5;

function kmSplits(s: Sample[]): KmSplit[] {
  const out: KmSplit[] = [];
  if (s.length < 2) return out;
  let startT = s[0].t;
  let startD = s[0].d;
  let hrSum = 0;
  let hrDur = 0;
  let gain = 0;
  let loss = 0;
  let km = 1;
  let anchor: number | null = s[0].el;

  const close = (endT: number, endD: number) => {
    out.push({
      km,
      distanceM: Math.round(endD - startD),
      durationS: Math.round(endT - startT),
      avgHr: hrDur > 0 ? Math.round(hrSum / hrDur) : null,
      elevGainM: Math.round(gain),
      elevLossM: Math.round(loss),
    });
    km += 1;
    startT = endT;
    startD = endD;
    hrSum = hrDur = gain = loss = 0;
  };

  for (let i = 1; i < s.length; i++) {
    const a = s[i - 1];
    const b = s[i];
    const dt = b.t - a.t;
    if (dt > 0 && a.hr !== null) {
      hrSum += a.hr * dt;
      hrDur += dt;
    }
    // Dénivelé avec hystérésis : on ignore les variations de moins de ELEV_STEP m (bruit de l'altimètre).
    if (b.el !== null) {
      if (anchor === null) anchor = b.el;
      else if (b.el - anchor >= ELEV_STEP) {
        gain += b.el - anchor;
        anchor = b.el;
      } else if (anchor - b.el >= ELEV_STEP) {
        loss += anchor - b.el;
        anchor = b.el;
      }
    }
    // Franchissement d'une ou plusieurs bornes kilométriques : interpolation du temps.
    while (b.d >= km * 1000 && b.d > a.d) {
      const boundary = km * 1000;
      const f = (boundary - a.d) / (b.d - a.d);
      close(a.t + f * dt, boundary);
    }
  }
  const last = s[s.length - 1];
  if (last.d - startD >= 50) close(last.t, last.d);
  return out;
}

function downsample(s: Sample[], target: number): Streams {
  const step = Math.max(1, Math.ceil(s.length / target));
  const out: Streams = { d: [], t: [], hr: [], v: [], el: [] };
  for (let i = 0; i < s.length; i += step) {
    const bucket = s.slice(i, i + step);
    const first = bucket[0];
    const lastS = bucket[bucket.length - 1];
    const prev = i > 0 ? s[i - 1] : first;
    const hrs = bucket.map((x) => x.hr).filter((x): x is number => x !== null);
    const dt = lastS.t - prev.t;
    out.d.push(Math.round(lastS.d));
    out.t.push(Math.round(lastS.t));
    out.hr.push(hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : null);
    // Vitesse moyenne sur le paquet (Δdistance/Δtemps) : moins bruitée que la vitesse instantanée.
    out.v.push(dt > 0 ? r1((lastS.d - prev.d) / dt * 100) / 100 : null);
    out.el.push(lastS.el !== null ? r1(lastS.el) : null);
  }
  return out;
}

/** Encodage « encoded polyline » (Google), précision 1e-5. */
export function encodePolyline(points: [number, number][]): string | null {
  if (points.length < 2) return null;
  let out = "";
  let pLat = 0;
  let pLon = 0;
  const enc = (v: number) => {
    let x = v < 0 ? ~(v << 1) : v << 1;
    let s = "";
    while (x >= 0x20) {
      s += String.fromCharCode((0x20 | (x & 0x1f)) + 63);
      x >>= 5;
    }
    return s + String.fromCharCode(x + 63);
  };
  for (const [lat, lon] of points) {
    const a = Math.round(lat * 1e5);
    const b = Math.round(lon * 1e5);
    out += enc(a - pLat) + enc(b - pLon);
    pLat = a;
    pLon = b;
  }
  return out;
}

export function decodePolyline(str: string): [number, number][] {
  const pts: [number, number][] = [];
  let i = 0;
  let lat = 0;
  let lon = 0;
  const next = () => {
    let res = 0;
    let shift = 0;
    let b: number;
    do {
      b = str.charCodeAt(i++) - 63;
      res |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    return res & 1 ? ~(res >> 1) : res >> 1;
  };
  while (i < str.length) {
    lat += next();
    lon += next();
    pts.push([lat / 1e5, lon / 1e5]);
  }
  return pts;
}
