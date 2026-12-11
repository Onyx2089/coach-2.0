import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
const MAP_TILES = "https://tiles.openfreemap.org"; // fond de carte de l'écran Séance

// 'unsafe-inline' : Next injecte des scripts inline, et une CSP à nonce interdirait le prérendu
// (cacheComponents). 'unsafe-eval' et ws: ne servent qu'au serveur de développement.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' ${MAP_TILES}${isDev ? " ws:" : ""}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

// Vercel ajoute « Access-Control-Allow-Origin: * » aux pages prérendues : on le restreint au site.
const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
if (productionHost) {
  securityHeaders.push({ key: "Access-Control-Allow-Origin", value: `https://${productionHost}` });
}

const nextConfig: NextConfig = {
  // L'ancien écran Stats fait maintenant partie de Progression.
  async redirects() {
    return [{ source: "/stats", destination: "/progression?vue=regularite", permanent: false }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Service worker des notifications : toujours revérifié, jamais servi depuis un cache.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
