// Session : un cookie signé (HMAC-SHA256) qui contient seulement le mode (propriétaire ou invité)
// et une date d'expiration. Utilisé par le proxy et par le code serveur.
import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "foulee_session";
export const SESSION_MAX_AGE_S = 30 * 24 * 60 * 60; // 30 jours

export type Role = "owner" | "guest";

/**
 * Mot de passe invité (lecture seule). Sans la variable, l'accès invité est fermé.
 * Le changer déconnecte tous les invités.
 */
const guestPassword = () => process.env.GUEST_PASSWORD ?? "";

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

const VERSION: Record<Role, string> = { owner: "v1", guest: "g1" };

const passwordHash = (password: string) => sign(`pw:${password}`);

/** Le cookie invité est lié au mot de passe du moment. */
function signSession(role: Role, exp: string): string {
  const payload = `${VERSION[role]}.${exp}`;
  return sign(role === "guest" ? `${payload}.${passwordHash(guestPassword())}` : payload);
}

/** Crée la valeur du cookie : « v1.<expiration en s>.<signature> », ou « g1. » pour un invité. */
export function createSessionToken(role: Role, now = Date.now()): string {
  const exp = String(Math.floor(now / 1000) + SESSION_MAX_AGE_S);
  return `${VERSION[role]}.${exp}.${signSession(role, exp)}`;
}

/** Mode du cookie s'il est bien signé et pas expiré, sinon null. */
export function sessionRole(token: string | undefined, now = Date.now()): Role | null {
  const [version, exp, sig, ...rest] = (token ?? "").split(".");
  if (!exp || !sig || rest.length) return null;
  const role = version === VERSION.owner ? "owner" : version === VERSION.guest ? "guest" : null;
  if (!role || (role === "guest" && !guestPassword())) return null;
  if (!safeEqual(sig, signSession(role, exp))) return null;
  const expS = Number(exp);
  return Number.isFinite(expS) && expS * 1000 > now ? role : null;
}

/** Compare le mot de passe saisi à celui du mode choisi, en temps constant. */
export function checkPassword(role: Role, input: string): boolean {
  const expected = role === "guest" ? guestPassword() : process.env.APP_PASSWORD;
  if (role === "owner" && !expected) throw new Error("APP_PASSWORD manquante");
  if (!expected || !input) return false;
  // On compare des empreintes de même longueur pour ne rien révéler de la taille.
  return safeEqual(passwordHash(input), passwordHash(expected));
}
