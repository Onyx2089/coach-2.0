"use server";

import { refresh } from "next/cache";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { goals, settings } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto";
import { GarminError, resetGarminToken, testGarminKey } from "@/lib/garmin/client";
import { resolveGarminKey } from "@/lib/garmin/key";

export type FormState = {
  ok?: boolean;
  message?: string;
  errors?: Record<string, string>;
  /** Valeurs envoyées, réaffichées après l'envoi (React vide le formulaire). */
  values?: Record<string, string>;
};

const STYLES = ["concis", "detaille", "chiffres"] as const;
const DISTANCES = [5000, 10000, 21097.5, 42195];

/** « 1:55:00 » ou « 1:55 » (heures:minutes) → secondes. */
function parseTime(input: string): number | null {
  const m = input.trim().match(/^(\d{1,2}):([0-5]\d)(?::([0-5]\d))?$/);
  if (!m) return null;
  const s = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0);
  return s > 0 ? s : null;
}

/** Tester la clé saisie, ou à défaut la clé actuelle. */
export async function testGarmin(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAuth();
  const typed = String(formData.get("garminKey") ?? "").trim();
  const key = typed || (await resolveGarminKey()).key;
  if (!key) return { ok: false, message: "Aucune clé à tester" };
  try {
    await testGarminKey(key);
    return { ok: true, message: typed ? "Clé saisie valide (pas encore enregistrée)" : "Clé actuelle valide" };
  } catch (e) {
    return { ok: false, message: e instanceof GarminError ? e.message : "Garmin injoignable" };
  }
}

/** Vérifie puis enregistre la clé saisie, chiffrée. */
export async function saveGarminKey(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAuth();
  const key = String(formData.get("garminKey") ?? "").trim();
  if (!key) return { ok: false, message: "Saisis d’abord une clé" };
  try {
    await testGarminKey(key);
  } catch (e) {
    return { ok: false, message: `Clé non enregistrée : ${e instanceof GarminError ? e.message : "Garmin injoignable"}` };
  }
  let enc: string;
  try {
    enc = encryptSecret(key);
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Chiffrement impossible" };
  }
  await db
    .insert(settings)
    .values({ id: 1, garminApiKeyEnc: enc })
    .onConflictDoUpdate({ target: settings.id, set: { garminApiKeyEnc: enc, updatedAt: new Date() } });
  resetGarminToken();
  refresh();
  return { ok: true, message: "Clé vérifiée et enregistrée" };
}

/** Réglages du rapport + objectif. */
export async function saveConfig(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAuth();
  const errors: Record<string, string> = {};
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  const submitted: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (typeof v === "string" && !k.startsWith("$")) submitted[k] = v;

  const day = Number(get("reportDay"));
  if (!(day >= 1 && day <= 7)) errors.reportDay = "Jour invalide";
  const hour = Number(get("reportHour"));
  if (!(Number.isInteger(hour) && hour >= 0 && hour <= 23)) errors.reportHour = "Heure invalide";
  const style = get("reportStyle") as (typeof STYLES)[number];
  if (!STYLES.includes(style)) errors.reportStyle = "Style invalide";

  const race = get("race");
  const raceDate = get("raceDate");
  const distanceM = Number(get("distance"));
  const timeText = get("targetTime");
  const targetTimeS = timeText ? parseTime(timeText) : null;
  const goalWanted = Boolean(race || raceDate || timeText);
  if (goalWanted) {
    if (!race) errors.race = "Nom de la course requis";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raceDate)) errors.raceDate = "Date requise";
    if (!DISTANCES.includes(distanceM)) errors.distance = "Distance invalide";
    if (timeText && targetTimeS === null) errors.targetTime = "Format attendu : 1:55:00";
  }
  if (Object.keys(errors).length) return { ok: false, message: "Corrige les champs en rose", errors, values: submitted };

  const values = {
    reportDay: day,
    reportHour: hour,
    reportStyle: style,
    channelEmail: formData.get("channelEmail") === "on",
    channelNotification: formData.get("channelNotification") === "on",
    channelNotion: formData.get("channelNotion") === "on",
  };
  await db
    .insert(settings)
    .values({ id: 1, ...values })
    .onConflictDoUpdate({ target: settings.id, set: { ...values, updatedAt: new Date() } });

  if (goalWanted) {
    const goal = { race, raceDate, distanceM, targetTimeS };
    const [current] = await db
      .select({ id: goals.id })
      .from(goals)
      .where(eq(goals.active, true))
      .orderBy(desc(goals.id))
      .limit(1);
    if (current) {
      await db.update(goals).set({ ...goal, updatedAt: new Date() }).where(eq(goals.id, current.id));
    } else {
      await db.insert(goals).values(goal);
    }
  }

  refresh();
  return { ok: true, message: "Réglages enregistrés", values: submitted };
}
