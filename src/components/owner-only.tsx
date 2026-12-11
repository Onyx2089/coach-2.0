import type { ReactNode } from "react";
import { isOwner } from "@/lib/auth";

/** Cache aux invités ce qui sert à modifier. Le vrai blocage est `requireAuth` côté serveur. */
export async function OwnerOnly({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  return (await isOwner()) ? children : fallback;
}
