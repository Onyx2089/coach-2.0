"use server";

import { refresh } from "next/cache";
import { requireAuth } from "@/lib/auth";
import { answerAdjustment, createPlan } from "@/lib/plan";

export type PlanFormState = { ok?: boolean; message?: string; days?: number[]; longDay?: number };

export async function createPlanAction(_prev: PlanFormState, formData: FormData): Promise<PlanFormState> {
  await requireAuth();
  const days = [...new Set(formData.getAll("days").map(Number))]
    .filter((d) => Number.isInteger(d) && d >= 1 && d <= 7)
    .sort((a, b) => a - b);
  const longDay = Number(formData.get("longDay"));
  const back = { days, longDay };
  if (days.length < 2 || days.length > 5) return { ok: false, message: "Choisis entre 2 et 5 jours.", ...back };
  if (!days.includes(longDay)) {
    return { ok: false, message: "Le jour de la sortie longue doit faire partie de tes jours de course.", ...back };
  }
  const error = await createPlan(days, longDay);
  if (error) return { ok: false, message: error, ...back };
  refresh();
  return { ok: true, message: "Plan créé", ...back };
}

export async function adjustmentAction(formData: FormData): Promise<void> {
  await requireAuth();
  await answerAdjustment(formData.get("answer") === "accept");
  refresh();
}
