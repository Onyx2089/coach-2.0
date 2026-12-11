import "server-only";
import { eq } from "drizzle-orm";
import webpush, { WebPushError } from "web-push";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { addDays, parisDay } from "./dates";
import { getPlanForCron } from "./plan";
import { tomorrowMessage, type TomorrowMessage } from "./training/tomorrow";

// Notifications Web Push. Clés VAPID dans VAPID_PUBLIC_KEY et VAPID_PRIVATE_KEY
// (npx web-push generate-vapid-keys) ; sans elles, rien n'est envoyé.
const SUBJECT = "https://coach-20.vercel.app";

/** Clé publique à donner au navigateur pour s'abonner, ou null si les notifications ne sont pas configurées. */
export const vapidPublicKey = () => (process.env.VAPID_PRIVATE_KEY && process.env.VAPID_PUBLIC_KEY) || null;

export type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };

/** À n'appeler qu'après requireAuth(). */
export async function saveSubscription({ endpoint, keys }: Subscription): Promise<void> {
  await db
    .insert(pushSubscriptions)
    .values({ endpoint, p256dh: keys.p256dh, auth: keys.auth })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { p256dh: keys.p256dh, auth: keys.auth } });
}

/** À n'appeler qu'après requireAuth(). */
export async function removeSubscription(endpoint: string): Promise<void> {
  await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
}

/** Séance de demain (heure de Paris), d'après le plan actif. */
export async function tomorrowNotification(): Promise<TomorrowMessage> {
  const plan = await getPlanForCron();
  const sessions = plan ? [...plan.weeks, ...plan.recovery].flatMap((w) => w.sessions) : null;
  return tomorrowMessage(sessions, addDays(parisDay(new Date()).ymd, 1));
}

/** Envoie à tous les appareils abonnés. Ceux que le navigateur a désabonnés (404, 410) sont oubliés. */
export async function sendToAll(message: TomorrowMessage): Promise<{ sent: number; failed: number }> {
  const publicKey = vapidPublicKey();
  if (!publicKey) throw new Error("Notifications non configurées : VAPID_PUBLIC_KEY ou VAPID_PRIVATE_KEY manquante");
  webpush.setVapidDetails(SUBJECT, publicKey, process.env.VAPID_PRIVATE_KEY!);

  const subs = await db.select().from(pushSubscriptions);
  const payload = JSON.stringify({ ...message, tag: "demain" });
  let sent = 0;
  let failed = 0;
  for (const s of subs) {
    try {
      // Téléphone éteint : livrée quand il se rallume, jusqu'au lendemain 10 h ; après, elle ne sert plus.
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
        TTL: 12 * 3600,
      });
      sent++;
    } catch (e) {
      failed++;
      if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) {
        await removeSubscription(s.endpoint);
      } else {
        console.error("[push]", e instanceof WebPushError ? `${e.statusCode} ${e.body}` : e);
      }
    }
  }
  return { sent, failed };
}
