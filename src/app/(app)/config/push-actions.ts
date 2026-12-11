"use server";

import { requireAuth } from "@/lib/auth";
import { removeSubscription, saveSubscription, sendToAll, tomorrowNotification, type Subscription } from "@/lib/push";

const text = (v: unknown, max: number) => typeof v === "string" && v.length > 0 && v.length <= max;

export async function subscribePush(sub: Subscription): Promise<void> {
  await requireAuth();
  // Adresse d'un service de notification (Google, Apple, Mozilla…), toujours en https.
  if (!text(sub?.endpoint, 2000) || !sub.endpoint.startsWith("https://") || !text(sub.keys?.p256dh, 200) || !text(sub.keys?.auth, 100)) {
    throw new Error("Abonnement invalide");
  }
  await saveSubscription({ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } });
}

export async function unsubscribePush(endpoint: string): Promise<void> {
  await requireAuth();
  if (text(endpoint, 2000)) await removeSubscription(endpoint);
}

/** Envoie tout de suite la notification de ce soir, à tous les appareils abonnés. */
export async function sendTestPush(): Promise<string> {
  await requireAuth();
  try {
    const { sent, failed } = await sendToAll(await tomorrowNotification());
    if (sent === 0) return failed > 0 ? "Envoi refusé par le service de notification" : "Aucun appareil abonné";
    return `Envoyée à ${sent} appareil${sent > 1 ? "s" : ""}${failed ? ` (${failed} en échec)` : ""}`;
  } catch (e) {
    return e instanceof Error ? e.message : "Envoi impossible";
  }
}
