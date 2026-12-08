import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";

// drizzle-kit ne lit pas .env.local tout seul : on charge les mêmes fichiers que Next.js.
loadEnvConfig(process.cwd());

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    // Session pooler (port 5432) pour les migrations.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL!,
  },
});
