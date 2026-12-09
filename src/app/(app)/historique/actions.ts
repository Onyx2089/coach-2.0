"use server";

import { refresh } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { RUN_TYPES, type RunType } from "@/lib/history";

/** Corrige le type d'une séance (deviné à l'import ; la synchro ne l'écrase plus ensuite). */
export async function setRunType(formData: FormData): Promise<void> {
  await requireAuth();
  const id = Number(formData.get("id"));
  const type = String(formData.get("type")) as RunType;
  if (!Number.isInteger(id) || !RUN_TYPES.some((t) => t.key === type)) return;
  await db.update(activities).set({ type, updatedAt: new Date() }).where(eq(activities.id, id));
  refresh();
}
