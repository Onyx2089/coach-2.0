"use server";

import { refresh } from "next/cache";
import { requireAuth } from "@/lib/auth";
import { isDate } from "@/lib/dates";
import { AIMS } from "@/lib/training/cycle";
import { syncIntervalsLater } from "@/lib/intervals";
import { answerAdjustment, createPlan } from "@/lib/plan";

export type PlanFormState = { ok?: boolean; message?: string; };

export async function createPlanAction(_prev: PlanFormState, formData: FormData): Promise<PlanFormState> {
  await requireAuth();
  const days = [...new Set(formData.getAll("days").map(Number))]
    .filter((d) => Number.isInteger(d) && d >= 1 && d <= 7)
    .sort((a, b) => a - b);
  const longDay = Number(formData.get("longDay"));
  if (days.length < 2 || days.length > 5) return { ok: false, message: "Choisis entre 2 et 5 jours." };
  if (!days.includes(longDay)) {
    return { ok: false, message: "Le jour de la sortie longue doit faire partie de tes jours de course." };
  }
  const from = String(formData.get("from") ?? "");
  if (!isDate(from)) return { ok: false, message: "Choisis une date de début." };
  const aim = AIMS.find((a) => a.key === formData.get("aim"))?.key ?? null;
  const error = await createPlan(days, longDay, from, aim);
  if (error) return { ok: false, message: error };
  syncIntervalsLater();
  refresh();
  return { ok: true, message: "Plan créé" };
}

export async function adjustmentAction(formData: FormData): Promise<void> {
  await requireAuth();
  await answerAdjustment(formData.get("answer") === "accept");
  syncIntervalsLater();
  refresh();
}
