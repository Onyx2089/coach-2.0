"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { clearLoginAttempts, clientIpHash, consumeLoginAttempt } from "@/lib/login-limit";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
  checkPassword,
  createSessionToken,
} from "@/lib/session";

export type LoginState = { error?: string };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const role = formData.get("mode") === "guest" ? "guest" : "owner";
  const password = String(formData.get("password") ?? "");

  let ok = false;
  try {
    const ipHash = await clientIpHash(role);
    // Si l'IP est bloquée, le mot de passe n'est même pas vérifié.
    ok = (await consumeLoginAttempt(ipHash)) && checkPassword(role, password);
    if (ok) await clearLoginAttempts(ipHash);
  } catch (e) {
    // Compteur indisponible : on refuse plutôt que de laisser des essais illimités.
    console.error("[login]", e instanceof Error ? e.message : e);
    return { error: "Connexion indisponible pour le moment." };
  }

  if (!ok) {
    // Ralentit les essais en série. Même message que l'IP soit bloquée ou non.
    await new Promise((r) => setTimeout(r, 1000));
    return { error: "Connexion refusée. Vérifie le mot de passe ou réessaie plus tard." };
  }

  (await cookies()).set(SESSION_COOKIE, createSessionToken(role), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  });
  redirect("/");
}

export async function logout(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
