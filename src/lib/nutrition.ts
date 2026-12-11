import "server-only";
import { desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { requireViewer } from "./auth";
import { parisDay } from "./dates";
import { getPlan, type PlanSession } from "./plan";
import { getRaces, type Race } from "./races";
import type { RunType } from "./run";
import { predictTime } from "./training/zones";
import { getZones } from "./zones";

export type LastRun = {
  id: number;
  date: string;
  type: RunType;
  distanceM: number;
  durationS: number;
  /** Part du temps en zones 4 et 5, en %. */
  hardPct: number | null;
  /** Estimations de la montre. */
  calories: number | null;
  waterMl: number | null;
};

/** `durationS` : temps visé, sinon estimation prudente. */
export type FuelRace = Race & { durationS: number };

export type NutritionPage = {
  today: string;
  next: PlanSession | null;
  lastRun: LastRun | null;
  races: FuelRace[];
};

/** Allure supposée (s/km) quand aucun effort récent ne permet d'estimer un temps. */
const DEFAULT_PACE = 420;

const positive = (v: unknown) => (Number(v) > 0 ? Number(v) : null);

async function getLastRun(): Promise<LastRun | null> {
  const [r] = await db
    .select({
      id: activities.id,
      startedAt: activities.startedAt,
      type: activities.type,
      distanceM: activities.distanceM,
      durationS: activities.durationS,
      hrZones: activities.hrZones,
      calories: sql<string | null>`${activities.raw}->>'calories'`,
      water: sql<string | null>`${activities.raw}->>'waterEstimated'`,
    })
    .from(activities)
    .orderBy(desc(activities.startedAt))
    .limit(1);
  if (!r) return null;
  const z = (r.hrZones ?? {}) as Record<string, number>;
  const total = Object.values(z).reduce((a, b) => a + b, 0);
  return {
    id: r.id,
    date: parisDay(r.startedAt).ymd,
    type: r.type,
    distanceM: r.distanceM,
    durationS: r.durationS,
    hardPct: total > 0 ? (((z.z4 ?? 0) + (z.z5 ?? 0)) / total) * 100 : null,
    calories: positive(r.calories),
    waterMl: positive(r.water),
  };
}

export async function getNutritionPage(): Promise<NutritionPage> {
  await requireViewer();
  const [plan, { today, races }, zones, lastRun] = await Promise.all([getPlan(), getRaces(), getZones(), getLastRun()]);
  return {
    today,
    next: plan?.next ?? null,
    lastRun,
    races: races
      .filter((r) => r.date >= today)
      .map((r) => ({
        ...r,
        durationS: r.targetTimeS ?? predictTime(zones.efforts, r.distanceM)?.to ?? (r.distanceM / 1000) * DEFAULT_PACE,
      })),
  };
}
