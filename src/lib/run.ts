import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { requireViewer } from "./auth";
import type { RunDetail } from "./history";
import { decodePolyline, type KmSplit, type Streams } from "./garmin/details";

export type RunType = (typeof activities.$inferSelect)["type"];

export type RunPage = {
  id: number;
  startedAt: Date;
  type: RunType;
  name: string | null;
  distanceM: number;
  durationS: number;
  avgPaceSPerKm: number | null;
  avgHr: number | null;
  maxHr: number | null;
  elevationGainM: number | null;
  avgCadence: number | null;
  hrZones: RunDetail["hrZones"];
  claudeNote: string | null;
  splits: (KmSplit & { paceSPerKm: number })[];
  /** Tracé projeté dans un repère 0..1 (x vers l'est, y vers le sud), proportions respectées. */
  track: { points: [number, number][]; aspect: number } | null;
  /** Tracé brut [lat, lon], pour la carte. */
  coords: [number, number][];
  charts: { d: number[]; pace: (number | null)[]; hr: (number | null)[] } | null;
};

export async function getRunPage(id: number): Promise<RunPage | null> {
  await requireViewer();
  const [r] = await db.select().from(activities).where(eq(activities.id, id));
  if (!r) return null;

  const splits = (Array.isArray(r.splits) ? (r.splits as KmSplit[]) : [])
    .filter((s) => s.distanceM > 0)
    .map((s) => ({ ...s, paceSPerKm: s.durationS / (s.distanceM / 1000) }));

  const coords = r.polyline ? decodePolyline(r.polyline) : [];

  return {
    id: r.id,
    startedAt: r.startedAt,
    type: r.type,
    name: r.name,
    distanceM: r.distanceM,
    durationS: r.durationS,
    avgPaceSPerKm: r.avgPaceSPerKm,
    avgHr: r.avgHr,
    maxHr: r.maxHr,
    elevationGainM: r.elevationGainM,
    avgCadence: r.avgCadence,
    hrZones: r.hrZones as RunDetail["hrZones"],
    claudeNote: r.claudeNote,
    splits,
    track: coords.length ? projectTrack(coords) : null,
    coords,
    charts: buildCharts(r.streams as Partial<Streams> | null),
  };
}

function projectTrack(pts: [number, number][]): RunPage["track"] {
  if (pts.length < 2) return null;
  const lats = pts.map((p) => p[0]);
  const lons = pts.map((p) => p[1]);
  const midLat = ((Math.min(...lats) + Math.max(...lats)) / 2) * (Math.PI / 180);
  const xs = lons.map((l) => l * Math.cos(midLat));
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...lats), Math.max(...lats)];
  const span = Math.max(x1 - x0, y1 - y0) || 1;
  return {
    points: pts.map((_, i) => [(xs[i] - x0) / span, (y1 - lats[i]) / span]),
    aspect: (x1 - x0) / (y1 - y0 || 1),
  };
}

function buildCharts(s: Partial<Streams> | null): RunPage["charts"] {
  if (!s?.d || s.d.length < 3 || !s.v) return null;
  // Allure lissée (moyenne glissante sur 5 points) ; vitesse < 1 m/s = arrêt ou marche lente.
  const raw = s.v.map((v) => (v !== null && v >= 1 ? 1000 / v : null));
  const pace = raw.map((v, i) => {
    if (v === null) return null;
    const win = raw.slice(Math.max(0, i - 2), i + 3).filter((x): x is number => x !== null);
    return win.reduce((a, b) => a + b, 0) / win.length;
  });
  return { d: s.d, pace, hr: s.hr ?? s.d.map(() => null) };
}
