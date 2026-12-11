import "server-only";
import { asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { requireViewer } from "./auth";
import { parisDay } from "./dates";
import { computeBadges, computeRecords, type Badge, type Records } from "./training/records";

export type RecordsPage = { today: string; since: string | null; records: Records; badges: Badge[] };

const hourFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Europe/Paris" });
const numbers = (x: unknown): number[] => (Array.isArray(x) ? (x as number[]) : []);

export async function getRecordsPage(): Promise<RecordsPage> {
  await requireViewer();
  const rows = await db
    .select({
      id: activities.id,
      startedAt: activities.startedAt,
      type: activities.type,
      distanceM: activities.distanceM,
      durationS: activities.durationS,
      elevationM: activities.elevationGainM,
      zones: activities.hrZones,
      // Distance et temps seulement : le reste des courbes est inutile ici.
      d: sql<unknown>`${activities.streams}->'d'`,
      t: sql<unknown>`${activities.streams}->'t'`,
    })
    .from(activities)
    .orderBy(asc(activities.startedAt));
  const runs = rows.map(({ startedAt, d, t, zones, elevationM, ...r }) => ({
    ...r,
    date: parisDay(startedAt).ymd,
    hour: Number(hourFmt.format(startedAt)),
    elevationM: elevationM ?? 0,
    zones: zones as Record<string, number> | null,
    d: numbers(d),
    t: numbers(t),
  }));
  const { ymd: today } = parisDay(new Date());
  return { today, since: runs[0]?.date ?? null, records: computeRecords(runs, today), badges: computeBadges(runs) };
}
