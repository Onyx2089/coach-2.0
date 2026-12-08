import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL manquante (voir .env.example)");

// Pooler Supabase en mode transaction (port 6543) : les requêtes préparées
// ne sont pas supportées, d'où `prepare: false`.
const client = postgres(url, { prepare: false });

export const db = drizzle(client, { schema });
