import { timingSafeEqual } from "node:crypto";
import { sendToAll, tomorrowNotification } from "@/lib/push";

// Notification du soir : la séance de demain. Vercel Cron ne connaît que l'heure UTC et, en Hobby,
// déclenche dans l'heure prévue : vercel.json l'appelle à 20 h et 21 h UTC, et seul l'appel
// qui tombe à 22 h à Paris envoie (21 h UTC en hiver, 20 h UTC en été).
const HOUR = 22;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return got.length === expected.length && timingSafeEqual(got, expected);
}

const parisHour = (d: Date) =>
  Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }).format(d));

export async function GET(request: Request) {
  if (!authorized(request)) {
    return Response.json({ error: "Non autorisé" }, { status: 401 });
  }
  if (parisHour(new Date()) !== HOUR) {
    return Response.json({ ok: true, skipped: "pas encore 22 h à Paris" });
  }
  try {
    const message = await tomorrowNotification();
    return Response.json({ ok: true, ...(await sendToAll(message)) });
  } catch (e) {
    console.error("[cron/notify]", e);
    return Response.json({ ok: false, error: e instanceof Error ? e.message : "Erreur" }, { status: 500 });
  }
}
