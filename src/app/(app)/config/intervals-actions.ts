"use server";

import { refresh } from "next/cache";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto";
import { IntervalsError, syncIntervals, testIntervalsKey } from "@/lib/intervals";
import type { FormState } from "./actions";

const describe = (r: Awaited<ReturnType<typeof syncIntervals>>) =>
  r
    ? `Envoyé : ${r.created} ajoutée${r.created > 1 ? "s" : ""}, ${r.updated} modifiée${r.updated > 1 ? "s" : ""}, ${r.deleted} retirée${r.deleted > 1 ? "s" : ""}${r.zones ? ", zones recopiées" : ""}`
    : "Aucune clé enregistrée";

const failure = (e: unknown) => (e instanceof IntervalsError ? e.message : "Intervals.icu injoignable");

/** Vérifie la clé, l'enregistre chiffrée, puis envoie les séances. */
export async function saveIntervalsKey(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAuth();
  const key = String(formData.get("intervalsKey") ?? "").trim();
  if (!key) return { ok: false, message: "Colle d’abord ta clé" };
  if (key.length > 200) return { ok: false, message: "Clé trop longue" };
  let name: string;
  try {
    name = await testIntervalsKey(key);
  } catch (e) {
    return { ok: false, message: `Clé non enregistrée : ${failure(e)}` };
  }
  let enc: string;
  try {
    enc = encryptSecret(key);
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Chiffrement impossible" };
  }
  await db
    .insert(settings)
    .values({ id: 1, intervalsApiKeyEnc: enc })
    .onConflictDoUpdate({ target: settings.id, set: { intervalsApiKeyEnc: enc, updatedAt: new Date() } });
  let sent = "";
  try {
    sent = ` ${describe(await syncIntervals())}.`;
  } catch (e) {
    sent = ` Envoi raté : ${failure(e)}.`;
  }
  refresh();
  return { ok: true, message: `Clé enregistrée (${name}).${sent}` };
}

export async function sendToIntervals(): Promise<FormState> {
  await requireAuth();
  try {
    const message = describe(await syncIntervals());
    refresh();
    return { ok: true, message };
  } catch (e) {
    refresh();
    return { ok: false, message: failure(e) };
  }
}

/** Oublie la clé. Les séances déjà envoyées restent dans Intervals.icu. */
export async function removeIntervalsKey(): Promise<FormState> {
  await requireAuth();
  await db
    .insert(settings)
    .values({ id: 1 })
    .onConflictDoUpdate({
      target: settings.id,
      set: { intervalsApiKeyEnc: null, intervalsStatus: null, intervalsSyncedAt: null, updatedAt: new Date() },
    });
  refresh();
  return { ok: true, message: "Clé retirée" };
}
