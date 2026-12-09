"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** `ready: false` : écran pas encore intégré, affiché barré et non cliquable. */
const LINKS = [
  { href: "/", label: "Dashboard", ready: true },
  { href: "/plan", label: "Plan", ready: true },
  { href: "/courses", label: "Courses", ready: true },
  { href: "/rapports", label: "Rapports", ready: true },
  { href: "/historique", label: "Historique", ready: true },
  { href: "/stats", label: "Stats", ready: true },
  { href: "/records", label: "Records", ready: false },
  { href: "/carte", label: "Carte", ready: false },
  { href: "/coach", label: "Coach", ready: false },
  { href: "/config", label: "Config", ready: true },
] as const;

function NavLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Navigation principale"
      className="flex flex-wrap gap-x-[18px] gap-y-1 text-sm font-bold tracking-[2px] uppercase"
    >
      {LINKS.map(({ href, label, ready }) => {
        if (!ready) {
          return (
            <span
              key={href}
              aria-disabled="true"
              title="Bientôt disponible"
              className="cursor-not-allowed border-b-2 border-transparent pt-2.5 pb-1 text-ink-soft/50 line-through decoration-pink/70 decoration-2"
            >
              {label}
              <span className="sr-only"> (bientôt disponible)</span>
            </span>
          );
        }
        const current =
          pathname !== null &&
          (href === "/"
            ? pathname === "/"
            : pathname.startsWith(href) || (href === "/historique" && pathname.startsWith("/seance")));
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            className={
              current
                ? "border-b-2 border-cyan pt-2.5 pb-1 text-cyan no-underline"
                : "border-b-2 border-transparent pt-2.5 pb-1 text-ink-soft no-underline hover:text-cyan-light"
            }
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function ActiveNav() {
  return <NavLinks pathname={usePathname()} />;
}

/**
 * L'URL courante n'est connue qu'à la requête sur les routes dynamiques :
 * le menu s'affiche d'abord sans onglet actif, puis se met à jour.
 */
export function MainNav() {
  return (
    <Suspense fallback={<NavLinks pathname={null} />}>
      <ActiveNav />
    </Suspense>
  );
}
