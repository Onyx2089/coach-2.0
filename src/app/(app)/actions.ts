"use server";

import { refresh } from "next/cache";
import { count } from "drizzle-orm";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { syncGarmin } from "@/lib/garmin/sync";

export type SyncState = { ok?: boolean; message?: string };

export async function syncNow(): Promise<SyncState> {
  await requireAuth();
  try {
    // Premier import : on remonte un an d'historique, ensuite deux semaines suffisent.
    const [{ n }] = await db.select({ n: count() }).from(activities);
    const result = await syncGarmin({ days: n === 0 ? 365 : 14 });
    refresh();
    return {
      ok: true,
      message:
        (result.added
          ? `${result.added} nouvelle${result.added > 1 ? "s" : ""} course${result.added > 1 ? "s" : ""}`
          : "Aucune nouvelle course") +
        (result.detailed ? ` · ${result.detailed} détail${result.detailed > 1 ? "s" : ""} récupéré${result.detailed > 1 ? "s" : ""}` : "") +
        (result.detailsPending ? ` · ${result.detailsPending} restant${result.detailsPending > 1 ? "s" : ""}, relance la synchro` : ""),
    };
  } catch (e) {
    console.error("[syncNow]", e);
    return { ok: false, message: e instanceof Error ? e.message : "Échec de la synchro" };
  }
}
