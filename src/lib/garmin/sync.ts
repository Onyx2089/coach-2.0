import "server-only";
import { asc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { activities, goals, settings } from "@/db/schema";
import { parisDay } from "../dates";
import { getActivityDetails, listActivities, type GarminActivitySummary } from "./client";
import { parseDetails } from "./details";

type RunType = (typeof activities.$inferInsert)["type"];

/** Course à pied au sens Garmin : running, trail_running, treadmill_running, track_running… */
export function isRun(a: GarminActivitySummary): boolean {
  return /running/.test(a.activityType?.typeKey ?? "");
}

/** Course de l'écran Courses (table `goals`). */
export type KnownRace = { date: string; distanceM: number };

/** Écart accepté entre la distance de la course et celle de la montre : parcours et GPS ne tombent jamais juste. */
const RACE_DISTANCE_GAP = 0.15;

/** Même jour à Paris et distance proche : l'échauffement du matin n'est pas pris pour la course. */
const isRace = (a: GarminActivitySummary, race: KnownRace) =>
  parisDay(parseGmt(a.startTimeGMT)).ymd === race.date &&
  Math.abs((a.distance ?? 0) / race.distanceM - 1) <= RACE_DISTANCE_GAP;

/**
 * Type d'entraînement deviné à partir du résumé Garmin.
 * Heuristique simple, qui peut être corrigée à la main dans l'Historique.
 * Une course est reconnue à son étiquette Garmin, ou à une course de l'écran Courses le même jour.
 */
export function guessRunType(a: GarminActivitySummary, races: KnownRace[]): NonNullable<RunType> {
  const name = (a.activityName ?? "").toLowerCase();
  if (a.eventType?.typeKey === "race" || races.some((r) => isRace(a, r))) return "course";
  if (/fraction|interval|vma|seuil|30\/30|tempo|répét|repet|piste/.test(name) || a.activityType?.typeKey === "track_running") {
    return "fractionne";
  }
  const km = (a.distance ?? 0) / 1000;
  const min = (a.duration ?? 0) / 60;
  if (km >= 12 || min >= 75) return "sortie_longue";
  return "footing";
}

/** « 2026-12-06 09:12:17 » (UTC) → Date */
function parseGmt(s: string): Date {
  return new Date(s.replace(" ", "T") + "Z");
}

const int = (v: number | undefined) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);

export function toActivityRow(a: GarminActivitySummary, races: KnownRace[]): typeof activities.$inferInsert {
  const distanceM = a.distance ?? 0;
  const durationS = Math.round(a.movingDuration ?? a.duration ?? 0);
  const zones = [a.hrTimeInZone_1, a.hrTimeInZone_2, a.hrTimeInZone_3, a.hrTimeInZone_4, a.hrTimeInZone_5];

  return {
    garminId: String(a.activityId),
    startedAt: parseGmt(a.startTimeGMT),
    type: guessRunType(a, races),
    name: a.activityName ?? null,
    distanceM,
    durationS: Math.round(a.duration ?? durationS),
    avgPaceSPerKm: distanceM > 0 && durationS > 0 ? durationS / (distanceM / 1000) : null,
    avgHr: int(a.averageHR),
    maxHr: int(a.maxHR),
    elevationGainM: a.elevationGain ?? null,
    avgCadence: int(a.averageRunningCadenceInStepsPerMinute),
    hrZones: zones.some((z) => typeof z === "number")
      ? Object.fromEntries(zones.map((z, i) => [`z${i + 1}`, int(z) ?? 0]))
      : null,
    raw: a,
  };
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);

export type SyncResult = {
  fetched: number;
  runs: number;
  upserted: number;
  /** Courses qui n'étaient pas encore en base. */
  added: number;
  /** Séances dont le détail (tracé, splits, courbes) vient d'être récupéré. */
  detailed: number;
  /** Séances dont le détail reste à récupérer (budget de temps dépassé). */
  detailsPending: number;
  from: string;
  to: string;
};

/**
 * Récupère le détail des séances qui ne l'ont pas encore, dans la limite d'un budget de temps
 * (la fonction Vercel est coupée à 60 s). Les séances restantes passeront à la synchro suivante.
 */
export async function syncDetails({ budgetMs = 35_000 } = {}): Promise<{ detailed: number; pending: number }> {
  const deadline = Date.now() + budgetMs;
  const todo = await db
    .select({ id: activities.id, garminId: activities.garminId })
    .from(activities)
    .where(isNull(activities.streams))
    .orderBy(asc(activities.startedAt));

  let detailed = 0;
  for (const a of todo) {
    if (Date.now() > deadline) break;
    try {
      const { splits, streams, polyline } = parseDetails(await getActivityDetails(a.garminId));
      await db
        .update(activities)
        .set({ splits, streams, polyline, updatedAt: new Date() })
        .where(eq(activities.id, a.id));
      detailed += 1;
    } catch (e) {
      // Une séance en échec ne bloque pas les autres ; elle sera retentée.
      console.error(`[garmin] détail ${a.garminId} :`, e instanceof Error ? e.message : e);
    }
  }
  return { detailed, pending: todo.length - detailed };
}

/**
 * Récupère les courses des `days` derniers jours et les enregistre (insert ou mise à jour).
 * Idempotent : relancer la synchro ne crée pas de doublons (clé unique garmin_id).
 */
export async function syncGarmin({ days = 14 }: { days?: number } = {}): Promise<SyncResult> {
  const to = new Date();
  const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
  const list = await listActivities({ startDate: ymd(from), endDate: ymd(to) });
  const runs = list.filter(isRun);

  let upserted = 0;
  let added = 0;
  if (runs.length) {
    const races = await db.select({ date: goals.raceDate, distanceM: goals.distanceM }).from(goals);
    const rows = runs.map((a) => toActivityRow(a, races));
    // On ne réécrit pas `type` ni `claude_note` : ils peuvent avoir été corrigés ou enrichis.
    const res = await db
      .insert(activities)
      .values(rows)
      .onConflictDoUpdate({
        target: activities.garminId,
        set: {
          startedAt: sql`excluded.started_at`,
          name: sql`excluded.name`,
          distanceM: sql`excluded.distance_m`,
          durationS: sql`excluded.duration_s`,
          avgPaceSPerKm: sql`excluded.avg_pace_s_per_km`,
          avgHr: sql`excluded.avg_hr`,
          maxHr: sql`excluded.max_hr`,
          elevationGainM: sql`excluded.elevation_gain_m`,
          avgCadence: sql`excluded.avg_cadence`,
          hrZones: sql`excluded.hr_zones`,
          raw: sql`excluded.raw`,
          updatedAt: sql`now()`,
        },
      })
      // `xmax` vaut 0 pour une ligne ajoutée, autre chose pour une ligne mise à jour.
      .returning({ isNew: sql<boolean>`(xmax = 0)` });
    upserted = res.length;
    added = res.filter((r) => r.isNew).length;
  }

  await db
    .insert(settings)
    .values({ id: 1, garminLastSyncAt: new Date() })
    .onConflictDoUpdate({ target: settings.id, set: { garminLastSyncAt: new Date() } });

  const details = await syncDetails();

  return {
    fetched: list.length,
    runs: runs.length,
    upserted,
    added,
    detailed: details.detailed,
    detailsPending: details.pending,
    from: ymd(from),
    to: ymd(to),
  };
}
