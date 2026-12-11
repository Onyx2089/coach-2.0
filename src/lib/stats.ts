import "server-only";
import { asc, gte } from "drizzle-orm";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { requireViewer } from "./auth";
import { addDays, parisDay, parisMidnight, weekStartOf } from "./dates";

export const PERIODS = {
  "3m": { label: "3 MOIS", weeks: 13 },
  "6m": { label: "6 MOIS", weeks: 26 },
  "1a": { label: "1 AN", weeks: 52 },
} as const;
export type PeriodKey = keyof typeof PERIODS;

export type HeatCell = { ymd: string; distanceM: number; runs: number; future: boolean };
export type LoadPoint = { ymd: string; fitness: number; fatigue: number; freshness: number };
export type MonthPace = { month: string; label: string; paceSPerKm: number; avgHr: number | null; runs: number };

export type StatsData = {
  period: PeriodKey;
  weeks: number;
  /** Jours du lundi de la 1re semaine au dimanche de la semaine en cours (colonnes = semaines). */
  heatmap: HeatCell[];
  runCount: number;
  /** Une valeur par jour sur la période. */
  load: LoadPoint[];
  /** Vrai si la charge vient de Garmin (Training Load) pour toutes les séances. */
  loadFromGarmin: boolean;
  endurance: MonthPace[];
  totals: {
    distanceM: number;
    durationS: number;
    favoriteDay: number | null;
    zone2Pct: number | null;
    easyPct: number | null;
  };
};

const MONTH_FMT = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "UTC" });

type Zones = Partial<Record<"z1" | "z2" | "z3" | "z4" | "z5", number>>;

export async function getStats(period: PeriodKey, at?: Date): Promise<StatsData> {
  await requireViewer();
  const now = at ?? new Date();
  const { weeks } = PERIODS[period];

  const today = parisDay(now).ymd;
  const lastMonday = weekStartOf(now);
  const first = addDays(lastMonday, -7 * (weeks - 1));
  // 60 jours d'historique en plus pour amorcer la courbe de forme (moyenne sur 42 jours).
  const warmup = addDays(first, -60);

  const rows = await db
    .select({
      startedAt: activities.startedAt,
      type: activities.type,
      distanceM: activities.distanceM,
      durationS: activities.durationS,
      avgHr: activities.avgHr,
      hrZones: activities.hrZones,
      raw: activities.raw,
    })
    .from(activities)
    .where(gte(activities.startedAt, parisMidnight(warmup)))
    .orderBy(asc(activities.startedAt));

  const runs = rows.map((r) => {
    const { ymd, weekday } = parisDay(r.startedAt);
    const rawLoad = Number((r.raw as { activityTrainingLoad?: unknown } | null)?.activityTrainingLoad);
    return { ...r, ymd, weekday, garminLoad: Number.isFinite(rawLoad) && rawLoad > 0 ? rawLoad : null };
  });
  const inPeriod = runs.filter((r) => r.ymd >= first && r.ymd <= today);

  // --- Heatmap
  const byDay = new Map<string, { distanceM: number; runs: number }>();
  for (const r of inPeriod) {
    const d = byDay.get(r.ymd) ?? { distanceM: 0, runs: 0 };
    d.distanceM += r.distanceM;
    d.runs += 1;
    byDay.set(r.ymd, d);
  }
  const heatmap: HeatCell[] = [];
  for (let i = 0; i < weeks * 7; i++) {
    const ymd = addDays(first, i);
    const d = byDay.get(ymd);
    heatmap.push({ ymd, distanceM: d?.distanceM ?? 0, runs: d?.runs ?? 0, future: ymd > today });
  }

  // --- Forme / fatigue / fraîcheur (modèle classique : moyennes exponentielles 42 j et 7 j)
  // Charge d'une séance : Training Load Garmin ; à défaut, minutes × ratio moyen charge/minute.
  const withLoad = runs.filter((r) => r.garminLoad !== null);
  const perMinute =
    withLoad.length > 0
      ? withLoad.reduce((s, r) => s + r.garminLoad!, 0) / withLoad.reduce((s, r) => s + r.durationS / 60, 0)
      : 1;
  const dailyLoad = new Map<string, number>();
  for (const r of runs) {
    const l = r.garminLoad ?? (r.durationS / 60) * perMinute;
    dailyLoad.set(r.ymd, (dailyLoad.get(r.ymd) ?? 0) + l);
  }
  const load: LoadPoint[] = [];
  let ctl = 0;
  let atl = 0;
  for (let ymd = warmup; ymd <= today; ymd = addDays(ymd, 1)) {
    const l = dailyLoad.get(ymd) ?? 0;
    ctl += (l - ctl) / 42;
    atl += (l - atl) / 7;
    if (ymd >= first) {
      load.push({ ymd, fitness: round1(ctl), fatigue: round1(atl), freshness: round1(ctl - atl) });
    }
  }

  // --- Allure en endurance, par mois (footings uniquement)
  const months = new Map<string, { dist: number; dur: number; hrDur: number; hrSum: number; runs: number }>();
  for (const r of inPeriod) {
    if (r.type !== "footing" || r.distanceM < 1000) continue;
    const key = r.ymd.slice(0, 7);
    const m = months.get(key) ?? { dist: 0, dur: 0, hrDur: 0, hrSum: 0, runs: 0 };
    m.dist += r.distanceM;
    m.dur += r.durationS;
    m.runs += 1;
    if (r.avgHr) {
      m.hrSum += r.avgHr * r.durationS;
      m.hrDur += r.durationS;
    }
    months.set(key, m);
  }
  const endurance: MonthPace[] = [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, m]) => ({
      month,
      label: MONTH_FMT.format(new Date(`${month}-15T12:00:00Z`)).replace(".", "").toUpperCase(),
      paceSPerKm: m.dur / (m.dist / 1000),
      avgHr: m.hrDur > 0 ? Math.round(m.hrSum / m.hrDur) : null,
      runs: m.runs,
    }));

  // --- Totaux
  const weekdayCount = [0, 0, 0, 0, 0, 0, 0, 0];
  const zones = { z1: 0, z2: 0, z3: 0, z4: 0, z5: 0 };
  let distanceM = 0;
  let durationS = 0;
  for (const r of inPeriod) {
    distanceM += r.distanceM;
    durationS += r.durationS;
    weekdayCount[r.weekday] += 1;
    const z = (r.hrZones ?? {}) as Zones;
    for (const k of ["z1", "z2", "z3", "z4", "z5"] as const) zones[k] += z[k] ?? 0;
  }
  const zoneTotal = zones.z1 + zones.z2 + zones.z3 + zones.z4 + zones.z5;
  const maxDay = Math.max(...weekdayCount);

  return {
    period,
    weeks,
    heatmap,
    runCount: inPeriod.length,
    load,
    loadFromGarmin: withLoad.length === runs.length,
    endurance,
    totals: {
      distanceM,
      durationS,
      favoriteDay: maxDay > 0 ? weekdayCount.indexOf(maxDay) : null,
      zone2Pct: zoneTotal > 0 ? (zones.z2 / zoneTotal) * 100 : null,
      easyPct: zoneTotal > 0 ? ((zones.z1 + zones.z2) / zoneTotal) * 100 : null,
    },
  };
}

const round1 = (x: number) => Math.round(x * 10) / 10;
