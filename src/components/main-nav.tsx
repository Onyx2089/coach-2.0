"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/plan", label: "Plan" },
  { href: "/rapports", label: "Rapports" },
  { href: "/historique", label: "Historique" },
  { href: "/stats", label: "Stats" },
  { href: "/records", label: "Records" },
  { href: "/carte", label: "Carte" },
  { href: "/coach", label: "Coach" },
  { href: "/config", label: "Config" },
] as const;

function NavLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Navigation principale"
      className="flex flex-wrap gap-x-[18px] gap-y-1 text-sm font-bold tracking-[2px] uppercase"
    >
      {LINKS.map(({ href, label }) => {
        const current =
          pathname !== null && (href === "/" ? pathname === "/" : pathname.startsWith(href));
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
