import "server-only";
import { and, desc, eq, gt, gte } from "drizzle-orm";
import { db } from "@/db";
import { activities, sessionFeedback } from "@/db/schema";
import { requireAuth, requireViewer } from "./auth";
import { addDays, parisDay, parisMidnight } from "./dates";
import type { DatedFeeling, Feeling } from "./training/feeling";

type RunType = (typeof activities.$inferSelect)["type"];

export type FeelingRun = {
  id: number;
  date: string;
  type: RunType;
  distanceM: number;
  durationS: number;
  avgHr: number | null;
  feeling: Feeling | null;
};

const LISTED = 15;
/** Au-delà, le souvenir n'est plus fiable : on ne réclame plus le ressenti. */
const REMIND_DAYS = 4;

const query = () =>
  db
    .select({
      id: activities.id,
      startedAt: activities.startedAt,
      type: activities.type,
      distanceM: activities.distanceM,
      durationS: activities.durationS,
      avgHr: activities.avgHr,
      effort: sessionFeedback.effort,
      pain: sessionFeedback.pain,
      painArea: sessionFeedback.painArea,
      note: sessionFeedback.note,
    })
    .from(activities)
    .leftJoin(sessionFeedback, eq(sessionFeedback.activityId, activities.id));

type Row = Awaited<ReturnType<typeof query>>[number];

const toRun = ({ startedAt, effort, pain, painArea, note, ...run }: Row): FeelingRun => ({
  ...run,
  date: parisDay(startedAt).ymd,
  feeling: effort === null ? null : { effort, pain: pain ?? 0, painArea, note },
});

/** Séance choisie (sinon la dernière) et séances récentes. */
export async function getFeelingPage(id: number | null): Promise<{ selected: FeelingRun | null; runs: FeelingRun[] }> {
  await requireViewer();
  const runs = (await query().orderBy(desc(activities.startedAt)).limit(LISTED)).map(toRun);
  if (id === null) return { selected: runs[0] ?? null, runs };
  const known = runs.find((r) => r.id === id);
  if (known) return { selected: known, runs };
  const [row] = await query().where(eq(activities.id, id));
  return { selected: row ? toRun(row) : null, runs };
}

/** Dernière séance des derniers jours si son ressenti manque, pour le rappel du Dashboard. */
export async function getRunToRate(): Promise<FeelingRun | null> {
  await requireViewer();
  const since = parisMidnight(addDays(parisDay(new Date()).ymd, -REMIND_DAYS));
  const [row] = await query().where(gte(activities.startedAt, since)).orderBy(desc(activities.startedAt)).limit(1);
  return row && row.effort === null ? toRun(row) : null;
}

export async function getFeeling(activityId: number): Promise<Feeling | null> {
  await requireViewer();
  const [f] = await db.select().from(sessionFeedback).where(eq(sessionFeedback.activityId, activityId));
  return f ? { effort: f.effort, pain: f.pain, painArea: f.painArea, note: f.note } : null;
}

/** Ressentis des séances courues depuis `from` (AAAA-MM-JJ) et notés après `after`. */
export async function feelingsSince(from: string, after: Date): Promise<DatedFeeling[]> {
  await requireViewer();
  const rows = await db
    .select({
      startedAt: activities.startedAt,
      type: activities.type,
      effort: sessionFeedback.effort,
      pain: sessionFeedback.pain,
      painArea: sessionFeedback.painArea,
    })
    .from(sessionFeedback)
    .innerJoin(activities, eq(activities.id, sessionFeedback.activityId))
    .where(and(gte(activities.startedAt, parisMidnight(from)), gt(sessionFeedback.updatedAt, after)));
  return rows.map(({ startedAt, ...f }) => ({ ...f, date: parisDay(startedAt).ymd }));
}

/** Enregistre ou remplace un ressenti. Renvoie false si la séance n'existe pas. */
export async function saveFeeling(activityId: number, f: Feeling): Promise<boolean> {
  await requireAuth();
  const [row] = await db
    .select({ id: activities.id, old: sessionFeedback })
    .from(activities)
    .leftJoin(sessionFeedback, eq(sessionFeedback.activityId, activities.id))
    .where(eq(activities.id, activityId));
  if (!row) return false;
  const { old } = row;
  // Corriger seulement le commentaire ne doit pas relancer une proposition déjà traitée (voir plan.ts).
  const same = old && old.effort === f.effort && old.pain === f.pain && old.painArea === f.painArea;
  await db
    .insert(sessionFeedback)
    .values({ activityId, ...f })
    .onConflictDoUpdate({ target: sessionFeedback.activityId, set: { ...f, updatedAt: same ? old.updatedAt : new Date() } });
  return true;
}
