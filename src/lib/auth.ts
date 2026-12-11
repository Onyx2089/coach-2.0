import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { SESSION_COOKIE, sessionRole, type Role } from "./session";

/** Qui fait la requête, ou null sans session valide. */
async function getRole(): Promise<Role | null> {
  // La vérification lit l'heure (expiration) : on attend une vraie requête,
  // sinon Next.js refuse cette lecture pendant le prérendu.
  await connection();
  return sessionRole((await cookies()).get(SESSION_COOKIE)?.value);
}

export const isOwner = async () => (await getRole()) === "owner";

/**
 * Réservé au propriétaire. À appeler dans chaque écriture, Server Action et Route Handler :
 * le proxy n'est qu'une première barrière (voir la doc Next « Data Security »).
 */
export async function requireAuth(): Promise<void> {
  const role = await getRole();
  if (role !== "owner") redirect(role === "guest" ? "/" : "/login");
}

/** Propriétaire ou invité. Seulement pour les lectures que les invités peuvent voir. */
export async function requireViewer(): Promise<void> {
  if ((await getRole()) === null) redirect("/login");
}
