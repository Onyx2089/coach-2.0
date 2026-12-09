// Copie le worker de MapLibre dans public/ : le bundler ne le sert pas tout seul.
// Lancé après chaque `npm install` (script postinstall), donc aussi sur Vercel.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const dist = dirname(require.resolve("maplibre-gl/package.json")) + "/dist";
const out = join(process.cwd(), "public", "maplibre");
mkdirSync(out, { recursive: true });
copyFileSync(join(dist, "maplibre-gl-worker.mjs"), join(out, "maplibre-gl-worker.mjs"));
console.log("maplibre-gl-worker.mjs copié dans public/maplibre/");
