import { timingSafeEqual } from "node:crypto";
import { GarminError } from "@/lib/garmin/client";
import { syncGarmin } from "@/lib/garmin/sync";

export const maxDuration = 60;

// Appelée chaque jour par Vercel Cron (voir vercel.json). Vercel envoie
// « Authorization: Bearer <CRON_SECRET> » quand la variable CRON_SECRET existe.
function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return got.length === expected.length && timingSafeEqual(got, expected);
}

export async function GET(request: Request) {
  if (!authorized(request)) {
    return Response.json({ error: "Non autorisé" }, { status: 401 });
  }
  try {
    const result = await syncGarmin({ days: 7 });
    return Response.json({ ok: true, ...result });
  } catch (e) {
    const status = e instanceof GarminError ? 502 : 500;
    console.error("[cron/sync]", e);
    return Response.json({ ok: false, error: e instanceof Error ? e.message : "Erreur" }, { status });
  }
}
