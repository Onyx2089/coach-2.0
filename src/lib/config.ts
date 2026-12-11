import "server-only";
import { count, eq } from "drizzle-orm";
import { db } from "@/db";
import { activities, settings } from "@/db/schema";
import { requireAuth } from "./auth";
import { resolveGarminKey, type GarminKeySource } from "./garmin/key";

export type ReportStyle = (typeof settings.$inferSelect)["reportStyle"];

export type ConfigData = {
  garmin: { source: GarminKeySource; undecryptable: boolean; lastSyncAt: Date | null; activityCount: number };
  intervals: { connected: boolean; syncedAt: Date | null; status: string | null };
  report: {
    day: number;
    hour: number;
    email: boolean;
    notification: boolean;
    notion: boolean;
    style: ReportStyle;
  };
};

export async function getConfig(): Promise<ConfigData> {
  await requireAuth();
  const [[s], [{ n }], key] = await Promise.all([
    db.select().from(settings).where(eq(settings.id, 1)),
    db.select({ n: count() }).from(activities),
    resolveGarminKey(),
  ]);
  return {
    garmin: { source: key.source, undecryptable: key.undecryptable, lastSyncAt: s?.garminLastSyncAt ?? null, activityCount: n },
    intervals: { connected: Boolean(s?.intervalsApiKeyEnc), syncedAt: s?.intervalsSyncedAt ?? null, status: s?.intervalsStatus ?? null },
    report: {
      day: s?.reportDay ?? 1,
      hour: s?.reportHour ?? 7,
      email: s?.channelEmail ?? true,
      notification: s?.channelNotification ?? false,
      notion: s?.channelNotion ?? false,
      style: s?.reportStyle ?? "concis",
    },
  };
}
