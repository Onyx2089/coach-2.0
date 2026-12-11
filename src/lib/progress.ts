import "server-only";
import { asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { requireViewer } from "./auth";
import { addDays, parisDay } from "./dates";
import { getPlanPage } from "./plan";
import {
  compareMonths,
  currentEstimates,
  estimateHistory,
  isSustained,
  roadToRace,
  type MonthComparison,
  type ProgressRun,
  type RoadWeek,
  type TrendPoint,
} from "./training/progress";
import type { Range } from "./training/zones";
import { ZONES_DAYS } from "./zones";

/** Distance dont on suit l'estimation dans le temps. */
const TREND_M = 10000;

export type ProgressPage = {
  goal: { name: string; date: string; distanceM: number } | null;
  /** Plus longue sortie des 90 derniers jours. */
  longest: { id: number; date: string; distanceM: number } | null;
  road: RoadWeek[];
  today: string;
  estimates: { label: string; time: Range | null }[];
  trend: TrendPoint[];
  months: MonthComparison;
  vo2max: TrendPoint[];
};

export async function getProgressPage(): Promise<ProgressPage> {
  await requireViewer();
  const { ymd: today } = parisDay(new Date());
  const [rows, { goal, plan }] = await Promise.all([
    db
      .select({
        id: activities.id,
        startedAt: activities.startedAt,
        distanceM: activities.distanceM,
        durationS: activities.durationS,
        avgPaceSPerKm: activities.avgPaceSPerKm,
        avgHr: activities.avgHr,
        maxHr: activities.maxHr,
        vo2max: sql<string | null>`${activities.raw}->>'vO2MaxValue'`,
      })
      .from(activities)
      .orderBy(asc(activities.startedAt)),
    getPlanPage(),
  ]);

  const runs: ProgressRun[] = rows.map((r) => ({
    id: r.id,
    date: parisDay(r.startedAt).ymd,
    distanceM: r.distanceM,
    durationS: r.durationS,
    avgPaceSPerKm: r.avgPaceSPerKm,
    avgHr: r.avgHr,
    vo2max: Number(r.vo2max) > 0 ? Number(r.vo2max) : null,
  }));
  const maxHr = rows.reduce<number | null>((a, r) => (r.maxHr && r.maxHr > (a ?? 0) ? r.maxHr : a), null);
  const recent = runs.filter((r) => r.date >= addDays(today, -ZONES_DAYS));
  const longest = recent.reduce<ProgressRun | null>((a, r) => (!a || r.distanceM > a.distanceM ? r : a), null);

  return {
    today,
    goal: goal && { name: goal.race, date: goal.raceDate, distanceM: goal.distanceM },
    longest,
    road: plan && !plan.aim ? roadToRace(plan.weeks, runs, goal?.race ?? "Course") : [],
    estimates: currentEstimates(recent.filter((r) => isSustained(r, maxHr))),
    trend: estimateHistory(runs, maxHr, TREND_M),
    months: compareMonths(runs, today),
    vo2max: runs.flatMap((r) => (r.vo2max ? [{ date: r.date, value: r.vo2max }] : [])),
  };
}
