import "server-only";
import { and, asc, desc, eq, gte, lt } from "drizzle-orm";
import { db } from "@/db";
import { activities, weeklyReports } from "@/db/schema";
import { requireViewer } from "./auth";
import { addDays, parisMidnight } from "./dates";
import type { RunType } from "./run";

/**
 * Format des données d'un rapport hebdo, stockées en JSON dans `weekly_reports`.
 * Tout rapport, rédigé par Claude Code ou plus tard par l’API, doit suivre exactement ce format.
 */
export type ReportStats = {
  distanceM: number;
  durationS: number;
  sessions: number;
  /** Séances prévues par le plan, si un plan existe. */
  sessionsPlanned?: number | null;
  avgPaceSPerKm?: number | null;
  /** Répartition facile / intense en % du temps (zones FC 1-2 vs 3-5). */
  easyPct?: number | null;
  longestRunM?: number | null;
  /** Écart de volume avec la semaine précédente, en %. */
  distanceDeltaPct?: number | null;
};

export type PlannedDay = {
  /** 1 = lundi … 7 = dimanche */
  day: number;
  /** Ex. « Fractionné 6 × 800 m » */
  title: string;
  /** Ex. « récup 2 min » */
  detail?: string;
};

export type ReportListItem = {
  weekStart: string;
  distanceM: number;
  sessions: number;
};

/** Une séance de la semaine et son compte rendu (`activities.claude_note`). */
export type ReportRun = {
  id: number;
  startedAt: Date;
  type: RunType;
  distanceM: number;
  durationS: number;
  avgPaceSPerKm: number | null;
  avgHr: number | null;
  note: string | null;
};

export type Report = {
  id: number;
  weekStart: string;
  generatedAt: Date;
  model: string;
  score: number | null;
  summary: string | null;
  body: string;
  strengths: string[];
  watchouts: string[];
  stats: ReportStats;
  nextWeekPlan: PlannedDay[];
  runs: ReportRun[];
  sendStatus: "en_attente" | "envoye" | "echec";
};

/** Archives : tous les rapports, du plus récent au plus ancien. */
export async function listReports(): Promise<ReportListItem[]> {
  await requireViewer();
  const rows = await db
    .select({ weekStart: weeklyReports.weekStart, stats: weeklyReports.stats })
    .from(weeklyReports)
    .orderBy(desc(weeklyReports.weekStart));
  return rows.map((r) => {
    const s = (r.stats ?? {}) as Partial<ReportStats>;
    return { weekStart: r.weekStart, distanceM: s.distanceM ?? 0, sessions: s.sessions ?? 0 };
  });
}

/** Séances du lundi au dimanche (heure de Paris), dans l'ordre. */
function weekRuns(weekStart: string): Promise<ReportRun[]> {
  return db
    .select({
      id: activities.id,
      startedAt: activities.startedAt,
      type: activities.type,
      distanceM: activities.distanceM,
      durationS: activities.durationS,
      avgPaceSPerKm: activities.avgPaceSPerKm,
      avgHr: activities.avgHr,
      note: activities.claudeNote,
    })
    .from(activities)
    .where(
      and(
        gte(activities.startedAt, parisMidnight(weekStart)),
        lt(activities.startedAt, parisMidnight(addDays(weekStart, 7))),
      ),
    )
    .orderBy(asc(activities.startedAt));
}

/** Un rapport (semaine donnée par son lundi YYYY-MM-DD), ou le plus récent. */
export async function getReport(weekStart?: string): Promise<Report | null> {
  await requireViewer();
  const base = db.select().from(weeklyReports);
  const [r] = weekStart
    ? await base.where(eq(weeklyReports.weekStart, weekStart)).limit(1)
    : await base.orderBy(desc(weeklyReports.weekStart)).limit(1);
  if (!r) return null;
  return {
    id: r.id,
    weekStart: r.weekStart,
    generatedAt: r.generatedAt,
    model: r.model,
    score: r.score,
    summary: r.summary,
    body: r.body,
    strengths: r.strengths ?? [],
    watchouts: r.watchouts ?? [],
    stats: (r.stats ?? {}) as ReportStats,
    nextWeekPlan: Array.isArray(r.nextWeekPlan) ? (r.nextWeekPlan as PlannedDay[]) : [],
    runs: await weekRuns(r.weekStart),
    sendStatus: r.sendStatus,
  };
}
