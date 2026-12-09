import "server-only";
import { resolveGarminKey } from "./key";

// Client minimal de la Garmin Connect Personal API (lecture seule).
// Doc : https://developer.garmin.com/gc-developer-program/personal/personal-api
// - Jeton : POST …/personal-api-key/token avec « Authorization: ApiKey <clé> »,
//   réponse = JWT en texte brut, valable 24 h, pas de refresh token.
// - Données : « Authorization: Bearer <jeton> ».

const BASE_URL = "https://personal.connectapi.garmin.com";
const TOKEN_PATH = "/personalapitoken-service/personal-api/personal-api-key/token";

export class GarminError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "GarminError";
  }
}

let cached: { token: string; expMs: number } | null = null;

async function apiKey(): Promise<string> {
  const { key } = await resolveGarminKey();
  if (!key) throw new GarminError("Clé API Garmin manquante (écran Config ou GARMIN_API_KEY)");
  return key;
}

/** Oublie le jeton en cache (après un changement de clé). */
export function resetGarminToken() {
  cached = null;
}

/** Demande un jeton avec cette clé, sans le mettre en cache : sert au bouton « Tester ». */
export async function testGarminKey(key: string): Promise<void> {
  await requestToken(key);
}

function jwtExpMs(token: string): number {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
    if (typeof payload.exp === "number") return payload.exp * 1000;
  } catch {
    // jeton non décodable : on retombe sur une durée prudente
  }
  return Date.now() + 60 * 60 * 1000;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const transient = (status: number) => status === 429 || status >= 500;

/**
 * fetch avec nouvelles tentatives sur les erreurs passagères (429, 5xx, réseau) :
 * l'API Garmin répond parfois lentement ou en 504.
 */
async function fetchRetry(input: URL | string, init: RequestInit, attempts = 3): Promise<Response> {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(input, { ...init, signal: AbortSignal.timeout(15_000) });
      if (!transient(res.status) || i >= attempts) return res;
    } catch (e) {
      if (i >= attempts) throw new GarminError(`Garmin injoignable : ${e instanceof Error ? e.message : e}`);
    }
    await sleep(1000 * 2 ** (i - 1)); // 1 s, 2 s…
  }
}

async function getToken(): Promise<string> {
  // Marge de 5 min avant l'expiration.
  if (cached && cached.expMs - 5 * 60 * 1000 > Date.now()) return cached.token;

  const token = await requestToken(await apiKey());
  cached = { token, expMs: jwtExpMs(token) };
  return token;
}

async function requestToken(key: string): Promise<string> {
  const res = await fetchRetry(BASE_URL + TOKEN_PATH, {
    method: "POST",
    headers: { Authorization: `ApiKey ${key}`, Accept: "*/*" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new GarminError(
      res.status === 401 || res.status === 403
        ? "Clé API Garmin refusée (expirée ou supprimée ?)"
        : `Échec de l'obtention du jeton Garmin (${res.status})`,
      res.status,
    );
  }
  return (await res.text()).trim();
}

async function get<T>(path: string, params?: Record<string, string | number | undefined>): Promise<T> {
  const url = new URL(BASE_URL + path);
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v !== undefined) url.searchParams.set(k, String(v));
  }

  const send = async () =>
    fetchRetry(url, {
      headers: { Authorization: `Bearer ${await getToken()}`, Accept: "application/json" },
      cache: "no-store",
    });

  let res = await send();
  if (res.status === 401) {
    // Jeton révoqué ou expiré plus tôt que prévu : on en redemande un, une fois.
    cached = null;
    res = await send();
  }
  if (!res.ok) throw new GarminError(`Garmin ${path} : HTTP ${res.status}`, res.status);
  return (await res.json()) as T;
}

/** Résumé d'activité tel que renvoyé par la recherche (champs utilisés seulement). */
export type GarminActivitySummary = {
  activityId: number;
  activityName?: string;
  /** « YYYY-MM-DD HH:MM:SS » en UTC. */
  startTimeGMT: string;
  startTimeLocal?: string;
  activityType?: { typeKey?: string };
  eventType?: { typeKey?: string };
  /** mètres */
  distance?: number;
  /** secondes */
  duration?: number;
  movingDuration?: number;
  /** m/s */
  averageSpeed?: number;
  averageHR?: number;
  maxHR?: number;
  /** mètres */
  elevationGain?: number;
  averageRunningCadenceInStepsPerMinute?: number;
  hrTimeInZone_1?: number;
  hrTimeInZone_2?: number;
  hrTimeInZone_3?: number;
  hrTimeInZone_4?: number;
  hrTimeInZone_5?: number;
  [key: string]: unknown;
};

/** Activités entre deux dates (YYYY-MM-DD, incluses), toutes pages confondues. */
export async function listActivities(opts: {
  startDate: string;
  endDate: string;
  activityType?: string;
}): Promise<GarminActivitySummary[]> {
  const pageSize = 50;
  const all: GarminActivitySummary[] = [];
  for (let start = 0; start < 2000; start += pageSize) {
    const page = await get<GarminActivitySummary[]>(
      "/activitylist-service/activities/search/activities",
      { start, limit: pageSize, startDate: opts.startDate, endDate: opts.endDate, activityType: opts.activityType },
    );
    all.push(...page);
    if (page.length < pageSize) break;
  }
  return all;
}

/** Détail d'une activité : courbes (FC, vitesse, distance, altitude…) et tracé GPS. */
export async function getActivityDetails(garminId: string): Promise<import("./details").GarminDetails> {
  return get(`/activity-service/activity/${encodeURIComponent(garminId)}/details`, {
    maxChartSize: 2000,
    maxPolylineSize: 4000,
  });
}
