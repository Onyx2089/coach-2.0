import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page introuvable" };

/** En plein écran, il n'y a pas de bouton Retour : cette page doit proposer une sortie. */
export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-[1180px] flex-col items-start gap-4">
      <h1 className="glitch font-display text-[36px] tracking-[2px] text-white">ERREUR_404</h1>
      <p>Cette page n’existe pas, ou plus.</p>
      <Link href="/" className="inline-flex min-h-11 items-center border border-cyan px-5 font-bold no-underline hover:bg-cyan/10">
        Retour au dashboard
      </Link>
    </main>
  );
}
