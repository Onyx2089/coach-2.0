import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "./session";

/** Vrai si la requête porte une session valide. */
export async function isAuthenticated(): Promise<boolean> {
  // La vérification lit l'heure (expiration) : on attend une vraie requête,
  // sinon Next.js refuse cette lecture pendant le prérendu.
  await connection();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySessionToken(token);
}

/**
 * À appeler dans chaque accès aux données, Server Action et Route Handler :
 * le proxy n'est qu'une première barrière (voir la doc Next « Data Security »).
 */
export async function requireAuth(): Promise<void> {
  if (!(await isAuthenticated())) redirect("/login");
}
