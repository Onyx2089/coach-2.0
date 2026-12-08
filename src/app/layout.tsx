import type { Metadata } from "next";
import { Orbitron, Rajdhani, Share_Tech_Mono } from "next/font/google";
import { MainNav } from "@/components/main-nav";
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
  title: { default: "Foulée", template: "%s · Foulée" },
  description: "Suivi de course Garmin et comptes rendus hebdo par Claude.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      className={`${orbitron.variable} ${rajdhani.variable} ${shareTechMono.variable} antialiased`}
    >
      <body className="px-5 py-8 sm:px-10">
        <div className="mx-auto flex max-w-[1180px] flex-col gap-6">
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div className="font-display text-[26px] font-extrabold tracking-[3px] text-pink [text-shadow:0_0_12px_var(--color-pink)]">
              FOULÉE//
            </div>
            <MainNav />
          </header>
          {children}
        </div>
      </body>
    </html>
  );
}
