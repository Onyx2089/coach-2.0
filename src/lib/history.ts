import "server-only";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { requireViewer } from "./auth";

export type RunType = (typeof activities.$inferSelect)["type"];

export const RUN_TYPES: { key: RunType; label: string; color: string }[] = [
  { key: "footing", label: "Footing", color: "var(--color-cyan)" },
  { key: "fractionne", label: "Fractionné", color: "var(--color-pink)" },
  { key: "sortie_longue", label: "Sortie longue", color: "var(--color-orange)" },
  { key: "course", label: "Course", color: "var(--color-green)" },
  { key: "autre", label: "Autre", color: "var(--color-ink-soft)" },
];

export type HistoryRun = {
  id: number;
  startedAt: Date;
  type: RunType;
  name: string | null;
  distanceM: number;
  durationS: number;
  avgPaceSPerKm: number | null;
};

export type RunDetail = HistoryRun & {
  avgHr: number | null;
  maxHr: number | null;
  elevationGainM: number | null;
  avgCadence: number | null;
  hrZones: { z1: number; z2: number; z3: number; z4: number; z5: number } | null;
  claudeNote: string | null;
};

/** Toutes les courses, de la plus récente à la plus ancienne. */
export async function listRuns(): Promise<HistoryRun[]> {
  await requireViewer();
  return db
    .select({
      id: activities.id,
      startedAt: activities.startedAt,
      type: activities.type,
      name: activities.name,
      distanceM: activities.distanceM,
      durationS: activities.durationS,
      avgPaceSPerKm: activities.avgPaceSPerKm,
    })
    .from(activities)
    .orderBy(desc(activities.startedAt));
}

export async function getRun(id: number): Promise<RunDetail | null> {
  await requireViewer();
  const [r] = await db
    .select({
      id: activities.id,
      startedAt: activities.startedAt,
      type: activities.type,
      name: activities.name,
      distanceM: activities.distanceM,
      durationS: activities.durationS,
      avgPaceSPerKm: activities.avgPaceSPerKm,
      avgHr: activities.avgHr,
      maxHr: activities.maxHr,
      elevationGainM: activities.elevationGainM,
      avgCadence: activities.avgCadence,
      hrZones: activities.hrZones,
      claudeNote: activities.claudeNote,
    })
    .from(activities)
    .where(eq(activities.id, id));
  if (!r) return null;
  const z = (r.hrZones ?? null) as Partial<Record<"z1" | "z2" | "z3" | "z4" | "z5", number>> | null;
  const zones = z ? { z1: z.z1 ?? 0, z2: z.z2 ?? 0, z3: z.z3 ?? 0, z4: z.z4 ?? 0, z5: z.z5 ?? 0 } : null;
  const total = zones ? zones.z1 + zones.z2 + zones.z3 + zones.z4 + zones.z5 : 0;
  return { ...r, hrZones: total > 0 ? zones : null };
}
