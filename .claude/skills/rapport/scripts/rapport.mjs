// Lance `commandes.ts` avec le vrai code de l'appli (plan, zones, dates), pour ne rien recalculer autrement.
// Usage : node rapport.mjs lire [AAAA-MM-JJ] | verifier <fichier> | publier <fichier> [--remplacer]
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const require = createRequire(path.join(root, "package.json"));

// `.env.local` n'est jamais affiché ; une variable déjà définie (base d'essai) reste prioritaire.
require("@next/env").loadEnvConfig(root, true, { info() {}, error: console.error });

const outdir = path.join(root, "node_modules/.cache");
mkdirSync(outdir, { recursive: true });
const outfile = path.join(outdir, "rapport.mjs");

await require("esbuild").build({
  entryPoints: [path.join(here, "commandes.ts")],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
  tsconfig: path.join(root, "tsconfig.json"),
  logLevel: "warning",
  plugins: [
    {
      // Hors du site, il n'y a ni cookie ni session : ce script tourne seulement sur l'ordinateur qui a déjà `.env.local`.
      name: "sans-session",
      setup(build) {
        build.onResolve({ filter: /^server-only$|(^|\/)auth$/ }, (a) => ({ path: a.path, namespace: "vide" }));
        build.onLoad({ filter: /.*/, namespace: "vide" }, () => ({
          contents: "export const requireAuth = async () => {}; export const requireViewer = async () => {};",
        }));
      },
    },
  ],
});

const { main } = await import(pathToFileURL(outfile).href);
try {
  await main(process.argv.slice(2));
  process.exit(0);
} catch (e) {
  console.error(e instanceof Error ? e.message : e, e?.cause?.message ?? "");
  process.exit(1);
}
