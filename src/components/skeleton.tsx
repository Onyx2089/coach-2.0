import type { ReactNode } from "react";

// Briques des squelettes de chargement. Un squelette reprend les mêmes classes et les mêmes titres
// que la vraie page : seules les données sont remplacées par des barres, pour que rien ne bouge.

const PULSE = "animate-pulse motion-reduce:animate-none";
/** Lettres sans signification, de largeur moyenne. */
const FILL = "rasoti lien mentiver les atrin ne lacritu ".repeat(30);

/** Enveloppe d'un squelette : annonce le chargement aux lecteurs d'écran. */
export function Loading({ label, className = "flex flex-col gap-6", children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={`relative ${className}`} aria-busy="true">
      <p role="status" className="sr-only">
        {label}
      </p>
      {children}
    </div>
  );
}

/** Texte à venir, d'environ `n` caractères : il passe à la ligne comme un vrai texte. */
export function Txt({ n, className = "" }: { n: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`${PULSE} [overflow-wrap:anywhere] text-transparent select-none [text-shadow:none] [background:linear-gradient(transparent_28%,var(--color-line)_28%_74%,transparent_74%)] ${className}`}
    >
      {FILL.slice(0, n).trimEnd()}
    </span>
  );
}

/** Bouton, lien ou étiquette à venir. `children` n'est pas visible : il donne la largeur. */
export function Ghost({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className={`${PULSE} inline-flex min-h-11 items-center justify-center border border-line bg-line/30 text-sm font-bold tracking-[2px] text-transparent select-none ${className}`}
    >
      {children}
    </span>
  );
}

/** Graphique, carte ou champ à venir : un bloc uni, à dimensionner. */
export function Block({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`${PULSE} bg-line/30 ${className}`} />;
}

/** `n` éléments, pour les listes et les tableaux. */
export const times = <T,>(n: number, item: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => item(i));
