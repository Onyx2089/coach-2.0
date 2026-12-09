// Session mono-utilisateur : un cookie signé (HMAC-SHA256) qui contient seulement
// une date d'expiration. Utilisé par le proxy et par le code serveur.
import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "foulee_session";
export const SESSION_MAX_AGE_S = 30 * 24 * 60 * 60; // 30 jours

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    throw new Error("SESSION_SECRET manquante ou trop courte (32 caractères minimum)");
  }
  return s;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Crée la valeur du cookie : « v1.<expiration en s>.<signature> ». */
export function createSessionToken(now = Date.now()): string {
  const exp = Math.floor(now / 1000) + SESSION_MAX_AGE_S;
  const payload = `v1.${exp}`;
  return `${payload}.${sign(payload)}`;
}

/** Vrai si le cookie est bien signé et pas expiré. */
export function verifySessionToken(token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const [version, exp, sig] = parts;
  if (!safeEqual(sig, sign(`${version}.${exp}`))) return false;
  const expS = Number(exp);
  return Number.isFinite(expS) && expS * 1000 > now;
}

/** Compare le mot de passe saisi à APP_PASSWORD, en temps constant. */
export function checkPassword(input: string): boolean {
  const expected = process.env.APP_PASSWORD;
  if (!expected) throw new Error("APP_PASSWORD manquante");
  // On compare des empreintes de même longueur pour ne rien révéler de la taille.
  const h = (v: string) => createHmac("sha256", secret()).update(`pw:${v}`).digest("base64url");
  return safeEqual(h(input), h(expected));
}
