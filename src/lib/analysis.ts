import "server-only";
import { and, desc, eq, gte, lt } from "drizzle-orm";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { requireViewer } from "./auth";
import { getFeeling } from "./feeling";
import type { Streams } from "./garmin/details";
import { getPlan } from "./plan";
import { analyseRun, type Analysis } from "./training/analysis";
import { isIntervals } from "./training/pace";
import type { ZoneTimes } from "./training/zones";
import { getZones, ZONES_DAYS } from "./zones";

const DAY_MS = 86400000;
/** Footings précédents comparés, et nombre minimal pour que la comparaison ait un sens. */
const COMPARED = 10;
const MIN_COMPARED = 3;

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Analyse d'une séance par des règles fixes, calculée à la lecture : rien n'est enregistré. */
export async function getAnalysis(id: number): Promise<{ analysis: Analysis; at: Date } | null> {
  await requireViewer();
  const now = new Date();
  const [r] = await db.select().from(activities).where(eq(activities.id, id));
  if (!r) return null;
  const [zones, plan, feeling, before] = await Promise.all([
    getZones(),
    getPlan(),
    getFeeling(id),
    db
      .select({ name: activities.name, distanceM: activities.distanceM, pace: activities.avgPaceSPerKm, hr: activities.avgHr })
      .from(activities)
      .where(
        and(
          eq(activities.type, "footing"),
          lt(activities.startedAt, r.startedAt),
          gte(activities.startedAt, new Date(r.startedAt.getTime() - ZONES_DAYS * DAY_MS)),
        ),
      )
      .orderBy(desc(activities.startedAt))
      .limit(30),
  ]);

  const s = r.streams as Partial<Streams> | null;
  const planned = plan && [...plan.weeks, ...plan.recovery].flatMap((w) => w.sessions).find((x) => x.run?.id === id);
  const usual = before.filter((b) => b.pace && b.hr && b.distanceM >= 1500 && !isIntervals(b.name)).slice(0, COMPARED);
  // Garmin ajuste les zones au fil du temps : celles d'aujourd'hui ne valent pas pour une vieille séance.
  const recent = now.getTime() - r.startedAt.getTime() <= ZONES_DAYS * DAY_MS;

  return {
    at: now,
    analysis: analyseRun({
      run: {
        type: r.type,
        intervals: isIntervals(r.name),
        distanceM: r.distanceM,
        durationS: r.durationS,
        paceSPerKm: r.avgPaceSPerKm,
        avgHr: r.avgHr,
        elevationGainM: r.elevationGainM,
        zones: r.hrZones as ZoneTimes | null,
        curves: s?.d && s.t && s.v && s.hr ? { d: s.d, t: s.t, hr: s.hr, v: s.v } : null,
      },
      limits: recent ? zones.limits : [],
      maxHr: zones.maxHr,
      planned: planned ? { type: planned.type, durationS: planned.targetDurationS, distanceM: planned.targetDistanceM } : null,
      usual:
        usual.length >= MIN_COMPARED
          ? { paceSPerKm: median(usual.map((b) => b.pace!)), hr: median(usual.map((b) => b.hr!)), count: usual.length }
          : null,
      feeling,
    }),
  };
}
