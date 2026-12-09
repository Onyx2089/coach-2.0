import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) {
  // Pas d'erreur au chargement du module (le build doit passer sans variables) :
  // les requêtes échoueront à l'exécution tant que la variable n'est pas définie.
  console.error("DATABASE_URL manquante (voir .env.example)");
}

function createClient() {
  return postgres(url ?? "postgres://database-url-manquante@127.0.0.1:1/none", {
    // Pooler Supabase en mode transaction (port 6543) : pas de requêtes préparées.
    prepare: false,
    // Pas de requête de découverte des types à l'ouverture de chaque connexion :
    // inutile ici (aucune colonne tableau) et source de blocages via le pooler.
    fetch_types: false,
    // Une seule requête à la fois par connexion : enchaînées sans attendre la réponse,
    // elles se figent dans le pooler dès que la charge dépasse le nombre de connexions.
    max_pipeline: 1,
  });
}

// En dev, le rechargement à chaud réévalue ce module : on garde un seul client
// pour ne pas empiler des connexions orphelines vers le pooler.
const g = globalThis as unknown as { __fouleeSql?: ReturnType<typeof createClient> };
const client = g.__fouleeSql ?? createClient();
if (process.env.NODE_ENV !== "production") g.__fouleeSql = client;

export const db = drizzle(client, { schema });
