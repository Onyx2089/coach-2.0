import "server-only";
import { eq } from "drizzle-orm";
import { after } from "next/server";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { decryptSecret } from "./crypto";
import { addDays, parisDay } from "./dates";
import { getPlanForCron } from "./plan";
import { EXTERNAL_PREFIX, hrZones, toEvents, type IntervalsEvent } from "./training/intervals";
import { getZonesForCron } from "./zones";

// Envoi des séances du plan à Intervals.icu, qui les transmet à Garmin Connect puis à la montre
// (7 jours à l'avance). Clé API personnelle d'Intervals.icu, en Basic auth avec l'utilisateur « API_KEY » ;
// l'athlète « 0 » est celui de la clé. Doc : https://intervals.icu/api/v1/docs
// INTERVALS_API_URL : seulement pour tester contre un faux serveur local.
const API = `${process.env.INTERVALS_API_URL ?? "https://intervals.icu/api/v1"}/athlete/0`;
/** Première date envoyée (ou aujourd'hui si elle est passée). Phase de test : rien avant 2027. */
const FROM = "2027-01-01";
/** Pour l'instant : les 7 prochaines séances seulement. */
const COUNT = 7;
/** Plage relue dans Intervals.icu pour retirer nos anciennes séances devenues inutiles. */
const LOOKAHEAD_DAYS = 180;
const ZONE_NAMES = ["Z1", "Z2", "Z3", "Z4", "Z5"];

export class IntervalsError extends Error {}

async function call<T>(key: string, path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Basic ${Buffer.from(`API_KEY:${key}`).toString("base64")}`,
      "Content-Type": "application/json",
      "User-Agent": "Coach2.0",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (res.status === 401 || res.status === 403) throw new IntervalsError("Clé Intervals.icu refusée");
  if (!res.ok) throw new IntervalsError(`Intervals.icu a répondu ${res.status}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

/** Vérifie une clé ; renvoie le nom du compte. */
export async function testIntervalsKey(key: string): Promise<string> {
  const me = await call<{ name?: string }>(key, "");
  return me?.name ?? "compte Intervals.icu";
}

async function storedKey(): Promise<string | null> {
  const [row] = await db.select({ enc: settings.intervalsApiKeyEnc }).from(settings).where(eq(settings.id, 1));
  if (!row?.enc) return null;
  try {
    return decryptSecret(row.enc);
  } catch {
    throw new IntervalsError("Clé Intervals.icu illisible ici (ENCRYPTION_KEY différente) : enregistre-la à nouveau");
  }
}

type Existing = IntervalsEvent & { id: number };

const same = (a: Existing, b: IntervalsEvent) =>
  a.name === b.name &&
  a.start_date_local.slice(0, 10) === b.start_date_local.slice(0, 10) &&
  (a.description ?? "").trim() === b.description.trim() &&
  (a.moving_time ?? null) === (b.moving_time ?? null);

/** Recopie les zones de fréquence de Garmin dans Intervals.icu, pour que « Z2 HR » y veuille dire la même chose. */
async function syncZones(key: string, zones: number[]): Promise<boolean> {
  const run = await call<{ hr_zones?: number[] | null }>(key, "/sport-settings/Run");
  if (JSON.stringify(run?.hr_zones ?? []) === JSON.stringify(zones)) return false;
  await call(key, "/sport-settings/Run", {
    method: "PUT",
    body: { hr_zones: zones, hr_zone_names: ZONE_NAMES, max_hr: zones[zones.length - 1] },
  });
  return true;
}

export type IntervalsResult = { created: number; updated: number; deleted: number; zones: boolean };

/**
 * Met le calendrier Intervals.icu à jour : crée, modifie ou supprime les séances créées par Coach 2.0
 * (repérées par leur `external_id`). Celles ajoutées à la main ne sont jamais touchées.
 * Ne vérifie pas la session : à appeler depuis le cron ou après requireAuth(). Null sans clé.
 */
export async function syncIntervals(): Promise<IntervalsResult | null> {
  let result: IntervalsResult | null = null;
  try {
    const key = await storedKey();
    if (!key) return null;

    const today = parisDay(new Date()).ymd;
    const from = today > FROM ? today : FROM;
    const [plan, zonesData] = await Promise.all([getPlanForCron(), getZonesForCron()]);

    const hr = hrZones(zonesData.limits, zonesData.maxHr);
    const zones = hr ? await syncZones(key, hr) : false;

    const sessions = plan
      ? [...plan.weeks, ...plan.recovery]
          .flatMap((w) => w.sessions)
          .filter((s) => s.date >= from)
          .sort((a, b) => a.date.localeCompare(b.date))
          .slice(0, COUNT)
      : [];
    const wanted = toEvents(sessions, { tempo: zonesData.tempo, race: zonesData.race?.pace ?? null });

    const listed = await call<(Existing & { external_id?: string | null })[]>(
      key,
      `/events?oldest=${from}&newest=${addDays(from, LOOKAHEAD_DAYS)}&category=WORKOUT`,
    );
    const ours = new Map(listed.filter((e) => e.external_id?.startsWith(EXTERNAL_PREFIX)).map((e) => [e.external_id, e]));

    const create = wanted.filter((w) => !ours.has(w.external_id));
    const change = wanted.flatMap((w) => {
      const e = ours.get(w.external_id);
      return e && !same(e, w) ? [{ id: e.id, event: w }] : [];
    });
    const ids = new Set(wanted.map((w) => w.external_id));
    const remove = [...ours.values()].filter((e) => !ids.has(e.external_id));

    if (create.length) await call(key, "/events/bulk", { method: "POST", body: create });
    for (const { id, event } of change) await call(key, `/events/${id}`, { method: "PUT", body: event });
    if (remove.length) await call(key, "/events/bulk-delete", { method: "PUT", body: remove.map((e) => ({ id: e.id })) });

    result = { created: create.length, updated: change.length, deleted: remove.length, zones };
    const last = sessions.at(-1)?.date;
    await saveStatus(
      wanted.length
        ? `${wanted.length} séance${wanted.length > 1 ? "s" : ""} du ${sessions[0].date} au ${last} à jour`
        : `Aucune séance à envoyer à partir du ${from}`,
    );
    return result;
  } catch (e) {
    const message = e instanceof IntervalsError ? e.message : "Intervals.icu injoignable";
    console.error("[intervals]", e);
    await saveStatus(`Échec : ${message}`).catch(() => {});
    throw e instanceof IntervalsError ? e : new IntervalsError(message);
  }
}

async function saveStatus(status: string) {
  await db
    .insert(settings)
    .values({ id: 1, intervalsStatus: status, intervalsSyncedAt: new Date() })
    .onConflictDoUpdate({ target: settings.id, set: { intervalsStatus: status, intervalsSyncedAt: new Date() } });
}

/** Après une modification du plan ou des courses : envoi une fois la réponse partie, sans la retarder. */
export function syncIntervalsLater(): void {
  after(() => syncIntervals().catch(() => {}));
}
