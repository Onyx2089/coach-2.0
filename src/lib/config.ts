import "server-only";
import { count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { activities, goals, settings } from "@/db/schema";
import { requireAuth } from "./auth";
import { resolveGarminKey, type GarminKeySource } from "./garmin/key";

export type ReportStyle = (typeof settings.$inferSelect)["reportStyle"];

export type ConfigData = {
  garmin: { source: GarminKeySource; undecryptable: boolean; lastSyncAt: Date | null; activityCount: number };
  report: {
    day: number;
    hour: number;
    email: boolean;
    notification: boolean;
    notion: boolean;
    style: ReportStyle;
  };
  goal: { race: string; raceDate: string; distanceM: number; targetTimeS: number | null } | null;
};

export async function getConfig(): Promise<ConfigData> {
  await requireAuth();
  const [[s], [{ n }], [goal], key] = await Promise.all([
    db.select().from(settings).where(eq(settings.id, 1)),
    db.select({ n: count() }).from(activities),
    db.select().from(goals).where(eq(goals.active, true)).orderBy(desc(goals.id)).limit(1),
    resolveGarminKey(),
  ]);
  return {
    garmin: { source: key.source, undecryptable: key.undecryptable, lastSyncAt: s?.garminLastSyncAt ?? null, activityCount: n },
    report: {
      day: s?.reportDay ?? 1,
      hour: s?.reportHour ?? 7,
      email: s?.channelEmail ?? true,
      notification: s?.channelNotification ?? false,
      notion: s?.channelNotion ?? false,
      style: s?.reportStyle ?? "concis",
    },
    goal: goal
      ? { race: goal.race, raceDate: goal.raceDate, distanceM: goal.distanceM, targetTimeS: goal.targetTimeS }
      : null,
  };
}
