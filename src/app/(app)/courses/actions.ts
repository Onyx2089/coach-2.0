"use server";

import { refresh } from "next/cache";
import { requireAuth } from "@/lib/auth";
import { checkRace, deleteRace, previewRace, saveRace, type RaceInput, type RacePreview } from "@/lib/races";

export type RaceFormState = { ok?: boolean; message?: string; errors?: Record<string, string>; preview?: RacePreview };

/** Distances officielles : « 21,1 » saisi à la main vaut un semi. */
const OFFICIAL = [21097.5, 42195];

function parseDistance(text: string): number | null {
  if (!/^\d{1,3}([.,]\d{1,3})?$/.test(text)) return null;
  const m = Math.round(Number(text.replace(",", ".")) * 1000);
  if (m < 1000 || m > 200000) return null;
  return OFFICIAL.find((o) => Math.abs(o - m) <= 100) ?? m;
}

const isDate = (s: string) => {
  const d = new Date(`${s}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
};

/** Aperçu (`intent=preview`) puis enregistrement (`intent=save`) d'une course. */
export async function raceAction(_prev: RaceFormState, formData: FormData): Promise<RaceFormState> {
  await requireAuth();
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  const errors: Record<string, string> = {};

  const name = get("name");
  if (!name || name.length > 80) errors.name = name ? "80 caractères au plus" : "Donne un nom à la course";
  const date = get("date");
  if (!isDate(date)) errors.date = "Choisis une date";
  const distanceM = parseDistance(get("distance"));
  if (distanceM === null) errors.distance = "Entre 1 et 200 km, par exemple 10 ou 21,1";
  const priority = get("priority");
  if (priority !== "principale" && priority !== "secondaire") errors.priority = "Choisis principale ou secondaire";

  let targetTimeS: number | null = null;
  if (get("goal") === "temps") {
    const [h, m, s] = ["h", "m", "s"].map((k) => Number(get(k) || 0));
    const valid = [h, m, s].every(Number.isInteger) && h >= 0 && h <= 47 && m >= 0 && m <= 59 && s >= 0 && s <= 59;
    targetTimeS = valid ? h * 3600 + m * 60 + s : 0;
    const pace = distanceM ? targetTimeS / (distanceM / 1000) : null;
    if (targetTimeS <= 0) errors.time = "Indique le temps que tu vises";
    else if (pace !== null && (pace < 150 || pace > 1200)) errors.time = "Ce temps ne correspond pas à la distance";
  }
  if (Object.keys(errors).length) return { ok: false, message: "Corrige les champs en rose", errors };

  const id = Number(get("id"));
  const input: RaceInput = {
    id: Number.isInteger(id) && id > 0 ? id : null,
    name,
    date,
    distanceM: distanceM!,
    targetTimeS,
    main: priority === "principale",
  };
  const problem = await checkRace(input);
  if (problem) return { ok: false, message: problem };

  if (get("intent") !== "save") return { preview: await previewRace(input) };
  await saveRace(input);
  refresh();
  return { ok: true, message: `« ${name} » est enregistrée` };
}

export async function deleteRaceAction(formData: FormData): Promise<void> {
  await requireAuth();
  const id = Number(formData.get("id"));
  if (Number.isInteger(id) && id > 0) await deleteRace(id);
  refresh();
}
