"use server";

import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { saveFeeling } from "@/lib/feeling";
import { AREAS, EFFORTS, PAINS } from "@/lib/training/feeling";

export type FeelingFormState = { message?: string; errors?: Record<string, string> };

const NOTE_MAX = 500;

export async function feelingAction(_prev: FeelingFormState, formData: FormData): Promise<FeelingFormState> {
  await requireAuth();
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  const errors: Record<string, string> = {};

  const id = Number(get("id"));
  const effort = EFFORTS.find((e) => String(e.value) === get("effort"))?.value;
  if (!effort) errors.effort = "Choisis un niveau d’effort";
  const pain = PAINS.find((p) => String(p.value) === get("pain"))?.value;
  if (pain === undefined) errors.pain = "Indique si tu as eu mal";
  const painArea = pain ? (AREAS.find((a) => a === get("painArea")) ?? null) : null;
  if (pain && !painArea) errors.painArea = "Indique où";
  const note = get("note");
  if (note.length > NOTE_MAX) errors.note = `${NOTE_MAX} caractères au plus`;
  if (!effort || pain === undefined || Object.keys(errors).length) {
    return { message: "Complète les champs en rose", errors };
  }

  const saved = Number.isInteger(id) && id > 0 && (await saveFeeling(id, { effort, pain, painArea, note: note || null }));
  if (!saved) return { message: "Cette séance n’existe plus." };
  redirect(`/ressenti?seance=${id}`);
}
