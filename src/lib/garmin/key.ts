import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { decryptSecret } from "../crypto";

export type GarminKeySource = "base" | "env" | null;

export type GarminKeyInfo = {
  key: string | null;
  source: GarminKeySource;
  /** Une clé est en base mais ne se déchiffre pas (ENCRYPTION_KEY différente ?). */
  undecryptable: boolean;
};

/**
 * Clé API Garmin à utiliser : celle enregistrée (chiffrée) depuis l'écran Config,
 * sinon la variable d'environnement GARMIN_API_KEY.
 */
export async function resolveGarminKey(): Promise<GarminKeyInfo> {
  const [row] = await db
    .select({ enc: settings.garminApiKeyEnc })
    .from(settings)
    .where(eq(settings.id, 1));
  let undecryptable = false;
  if (row?.enc) {
    try {
      return { key: decryptSecret(row.enc), source: "base", undecryptable: false };
    } catch (e) {
      console.error("[garmin] clé en base illisible :", e instanceof Error ? e.message : e);
      undecryptable = true;
    }
  }
  const env = process.env.GARMIN_API_KEY?.trim();
  return env ? { key: env, source: "env", undecryptable } : { key: null, source: null, undecryptable };
}
