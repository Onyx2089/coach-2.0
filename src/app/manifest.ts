import type { MetadataRoute } from "next";

/** Installation sur l'écran d'accueil : icône et ouverture en plein écran, sans barres de navigateur. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Coach 2.0",
    short_name: "Coach 2.0",
    description: "Suivi de course et plan d’entraînement.",
    lang: "fr",
    start_url: "/",
    display: "standalone",
    background_color: "#0A0820",
    theme_color: "#0A0820",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      // Logo réduit : Android peut découper le bord.
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
