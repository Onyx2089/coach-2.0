import type { Metadata, Viewport } from "next";
import { Orbitron, Rajdhani, Share_Tech_Mono } from "next/font/google";
import { Splash } from "@/components/splash";
import "./globals.css";

const orbitron = Orbitron({
  variable: "--font-orbitron",
  subsets: ["latin"],
  weight: ["600", "800"],
});

const rajdhani = Rajdhani({
  variable: "--font-rajdhani",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const shareTechMono = Share_Tech_Mono({
  variable: "--font-share-tech-mono",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: { default: "Coach 2.0", template: "%s · Coach 2.0" },
  description: "Suivi de course Garmin et comptes rendus hebdo par Claude.",
  robots: { index: false, follow: false },
  // iPhone : plein écran depuis l'écran d'accueil (Android lit manifest.ts).
  appleWebApp: { capable: true, title: "Coach 2.0", statusBarStyle: "black" },
};

export const viewport: Viewport = { themeColor: "#0A0820" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      // `Splash` y note que l'application est déjà ouverte, avant que React ne prenne le relais.
      suppressHydrationWarning
      className={`${orbitron.variable} ${rajdhani.variable} ${shareTechMono.variable} antialiased`}
    >
      <body className="px-5 py-8 sm:px-10">
        <Splash />
        {children}
      </body>
    </html>
  );
}
