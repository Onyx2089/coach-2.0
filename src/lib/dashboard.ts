import "server-only";
import { asc, desc, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { activities, goals, settings, trainingPlans, weeklyReports } from "@/db/schema";
import { requireViewer } from "./auth";
import { addDays, dayAsDate, isoWeek, parisDay, parisMidnight, weekStartOf } from "./dates";
import { aimOf } from "./training/cycle";

export type RunType = (typeof activities.$inferSelect)["type"];

export type DashboardRun = {
  id: number;
  startedAt: Date;
  type: RunType;
  name: string | null;
  distanceM: number;
  durationS: number;
  avgPaceSPerKm: number | null;
  avgHr: number | null;
};

type WeekTotals = { distanceM: number; durationS: number; sessions: number };

export type DashboardData = {
  week: { number: number; start: Date; end: Date };
  garmin: { configured: boolean; lastSyncAt: Date | null };
  kpis: {
    current: WeekTotals & { avgPaceSPerKm: number | null };
    previous: (WeekTotals & { avgPaceSPerKm: number | null }) | null;
  };
  /** 8 semaines, de la plus ancienne (S-7) à la semaine en cours (S-0). */
  volume: { label: string; km: number }[];
  report: { summary: string | null; strengths: string[]; watchouts: string[]; weekStart: string } | null;
  goal: {
    race: string;
    raceDate: string;
    targetTimeS: number | null;
    currentWeek: number | null;
    totalWeeks: number | null;
  } | null;
  /** Plan de progression en cours, sans course principale à venir. */
  cycle: { name: string; currentWeek: number; totalWeeks: number } | null;
  runs: DashboardRun[];
  /** Dernière séance courue, si elle date de moins de 8 semaines. */
  lastRun: DashboardRun | null;
};

const pace = (t: WeekTotals) => (t.distanceM > 0 ? t.durationS / (t.distanceM / 1000) : null);

export async function getDashboard(at?: Date): Promise<DashboardData> {
  // La session (cookie) est lue avant l'heure courante : c'est elle qui rend la page dynamique.
  await requireViewer();
  const now = at ?? new Date();

  const weekStart = weekStartOf(now);
  const firstWeek = addDays(weekStart, -7 * 7);

  const [rows, settingsRow, lastReport, goal, plan] = await Promise.all([
    db
      .select({
        id: activities.id,
        startedAt: activities.startedAt,
        type: activities.type,
        name: activities.name,
        distanceM: activities.distanceM,
        durationS: activities.durationS,
        avgPaceSPerKm: activities.avgPaceSPerKm,
        avgHr: activities.avgHr,
      })
      .from(activities)
      .where(gte(activities.startedAt, parisMidnight(firstWeek)))
      .orderBy(asc(activities.startedAt)),
    db.select({ lastSyncAt: settings.garminLastSyncAt, keyEnc: settings.garminApiKeyEnc }).from(settings).where(eq(settings.id, 1)),
    db
      .select({
        weekStart: weeklyReports.weekStart,
        summary: weeklyReports.summary,
        strengths: weeklyReports.strengths,
        watchouts: weeklyReports.watchouts,
      })
      .from(weeklyReports)
      .orderBy(desc(weeklyReports.weekStart))
      .limit(1),
    db
      .select({ id: goals.id, race: goals.race, raceDate: goals.raceDate, targetTimeS: goals.targetTimeS })
      .from(goals)
      .where(eq(goals.active, true))
      .orderBy(desc(goals.raceDate))
      .limit(1),
    db
      .select({ name: trainingPlans.name, startDate: trainingPlans.startDate, weeks: trainingPlans.weeks })
      .from(trainingPlans)
      .where(eq(trainingPlans.active, true))
      .orderBy(desc(trainingPlans.id))
      .limit(1),
  ]);

  // Totaux par semaine.
  const byWeek = new Map<string, WeekTotals>();
  for (let i = 0; i < 8; i++) byWeek.set(addDays(firstWeek, 7 * i), { distanceM: 0, durationS: 0, sessions: 0 });
  for (const r of rows) {
    const t = byWeek.get(weekStartOf(r.startedAt));
    if (!t) continue;
    t.distanceM += r.distanceM;
    t.durationS += r.durationS;
    t.sessions += 1;
  }
  const current = byWeek.get(weekStart)!;
  const prev = byWeek.get(addDays(weekStart, -7))!;

  // Plan : semaine en cours.
  const p = plan[0];
  let currentPlanWeek: number | null = null;
  if (p) {
    const diffDays = Math.round((dayAsDate(weekStart).getTime() - dayAsDate(weekStartOf(dayAsDate(p.startDate))).getTime()) / 86400000);
    const w = Math.floor(diffDays / 7) + 1;
    if (w >= 1 && w <= p.weeks) currentPlanWeek = w;
  }

  const r = lastReport[0];
  const g = goal[0];
  const aim = p ? aimOf(p.name) : null;
  const upcoming = g && g.raceDate >= parisDay(now).ymd;

  return {
    week: { number: isoWeek(weekStart), start: dayAsDate(weekStart), end: dayAsDate(addDays(weekStart, 6)) },
    garmin: { configured: Boolean(process.env.GARMIN_API_KEY || settingsRow[0]?.keyEnc), lastSyncAt: settingsRow[0]?.lastSyncAt ?? null },
    kpis: {
      current: { ...current, avgPaceSPerKm: pace(current) },
      previous: prev.sessions ? { ...prev, avgPaceSPerKm: pace(prev) } : null,
    },
    volume: [...byWeek.values()].map((t, i) => ({ label: `S-${7 - i}`, km: t.distanceM / 1000 })),
    report: r
      ? { weekStart: r.weekStart, summary: r.summary, strengths: r.strengths ?? [], watchouts: r.watchouts ?? [] }
      : null,
    goal: g
      ? { race: g.race, raceDate: g.raceDate, targetTimeS: g.targetTimeS, currentWeek: aim ? null : currentPlanWeek, totalWeeks: p?.weeks ?? null }
      : null,
    cycle: aim && currentPlanWeek && !upcoming ? { name: p.name, currentWeek: currentPlanWeek, totalWeeks: p.weeks } : null,
    runs: rows.filter((x) => weekStartOf(x.startedAt) === weekStart),
    lastRun: rows.at(-1) ?? null,
  };
}
