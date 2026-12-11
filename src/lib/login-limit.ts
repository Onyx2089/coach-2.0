import "server-only";
import { createHmac } from "node:crypto";
import { isIPv6 } from "node:net";
import { eq, lt, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { loginAttempts } from "@/db/schema";
import type { Role } from "./session";

// Au plus 5 essais par IP sur 15 minutes. Stocké en base : les fonctions Vercel
// ne partagent pas leur mémoire, un compteur en mémoire serait contournable.
const MAX_ATTEMPTS = 5;
const WINDOW = sql`interval '15 minutes'`;

/** IPv6 : on garde le préfixe /64, car un même abonné dispose de tout ce bloc d'adresses. */
function normalizeIp(ip: string): string {
  if (!isIPv6(ip)) return ip;
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return mapped[1];
  const [head, tail] = ip.split("%")[0].toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups =
    tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

/**
 * Empreinte de l'IP du visiteur, différente pour chaque mode : sinon une connexion invité réussie
 * remettrait à zéro les essais sur le mot de passe du propriétaire. Vercel réécrit x-forwarded-for, un client ne peut pas l'usurper.
 * HMAC plutôt que SHA-256 simple : toutes les IPv4 se retrouvent vite par essais à partir d'un SHA-256.
 */
export async function clientIpHash(role: Role): Promise<string> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "inconnue";
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET manquante");
  return createHmac("sha256", secret).update(`login-ip:${role === "guest" ? "invite:" : ""}${normalizeIp(ip)}`).digest("hex");
}

/**
 * Compte l'essai AVANT de vérifier le mot de passe, en une seule requête atomique :
 * des essais envoyés en parallèle ne peuvent pas passer entre les mailles.
 * Renvoie false si l'IP est bloquée.
 */
export async function consumeLoginAttempt(ipHash: string): Promise<boolean> {
  const expired = sql`${loginAttempts.windowStart} <= now() - ${WINDOW}`;
  const [row] = await db
    .insert(loginAttempts)
    .values({ ipHash, count: 1, windowStart: sql`now()` })
    .onConflictDoUpdate({
      target: loginAttempts.ipHash,
      set: {
        // Plafonné : inutile de compter au-delà du blocage.
        count: sql`case when ${expired} then 1 else least(${loginAttempts.count} + 1, ${MAX_ATTEMPTS + 1}::int) end`,
        windowStart: sql`case when ${expired} then now() else ${loginAttempts.windowStart} end`,
      },
    })
    .returning({ count: loginAttempts.count });
  return row.count <= MAX_ATTEMPTS;
}

/** Après une connexion réussie : remet le compteur à zéro et purge les vieilles lignes. */
export async function clearLoginAttempts(ipHash: string): Promise<void> {
  await db.delete(loginAttempts).where(eq(loginAttempts.ipHash, ipHash));
  await db.delete(loginAttempts).where(lt(loginAttempts.windowStart, sql`now() - interval '1 day'`));
}
