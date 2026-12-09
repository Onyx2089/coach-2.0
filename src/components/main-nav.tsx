"use client";

import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/plan", label: "Plan" },
  { href: "/courses", label: "Courses" },
  { href: "/zones", label: "Zones" },
  { href: "/rapports", label: "Rapports" },
  { href: "/historique", label: "Historique" },
  { href: "/stats", label: "Stats" },
  { href: "/config", label: "Config" },
] as const;

/** Écrans pas encore intégrés : affichés barrés et non cliquables. */
const SOON = ["Records", "Carte", "Coach"];

const MENU_ID = "menu-principal";
const closeMenu = () => document.getElementById(MENU_ID)?.hidePopover();

function isCurrent(pathname: string | null, href: string) {
  if (pathname === null) return false;
  if (href === "/") return pathname === "/";
  return pathname.startsWith(href) || (href === "/historique" && pathname.startsWith("/seance"));
}

function NavLinks({ pathname }: { pathname: string | null }) {
  return (
    <ul className="flex flex-col">
      {LINKS.map(({ href, label }) => {
        const current = isCurrent(pathname, href);
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={closeMenu}
              aria-current={current ? "page" : undefined}
              className={`flex min-h-12 items-center border-l-[3px] px-4 text-xl font-bold no-underline ${
                current
                  ? "border-cyan bg-cyan/10 text-cyan hover:text-cyan"
                  : "border-transparent text-ink hover:border-pink hover:bg-pink/10 hover:text-ink"
              }`}
            >
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ActiveLinks() {
  return <NavLinks pathname={usePathname()} />;
}

/**
 * Menu hamburger. L'attribut `popover` du navigateur gère l'ouverture, la touche Échap et le clic
 * à côté : il marche avant même le chargement du JavaScript.
 */
export function MainNav({ children }: { children?: ReactNode }) {
  return (
    <>
      <button
        type="button"
        popoverTarget={MENU_ID}
        className="flex min-h-11 cursor-pointer items-center gap-3 border border-cyan px-4 text-sm font-bold tracking-[2px] text-cyan hover:bg-cyan/10"
      >
        <span aria-hidden="true" className="flex w-5 flex-col gap-1">
          <span className="h-0.5 bg-current" />
          <span className="h-0.5 bg-current" />
          <span className="h-0.5 bg-current" />
        </span>
        MENU
      </button>
      <nav
        id={MENU_ID}
        popover="auto"
        aria-label="Navigation principale"
        className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-[min(320px,86vw)] overflow-y-auto border-0 border-l border-cyan bg-panel text-ink shadow-[0_0_28px_color-mix(in_srgb,var(--color-cyan)_40%,transparent)] backdrop:bg-night/75"
      >
        <div className="flex min-h-full flex-col gap-5 p-5">
          <div className="flex items-center justify-between">
            <span className="font-display text-sm tracking-[3px] text-ink-soft">MENU</span>
            <button
              type="button"
              popoverTarget={MENU_ID}
              popoverTargetAction="hide"
              aria-label="Fermer le menu"
              className="flex size-11 cursor-pointer items-center justify-center border border-line text-2xl leading-none text-ink-soft hover:border-pink hover:text-pink"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
          {/* L'URL n'est connue qu'à la requête sur les routes dynamiques : d'abord sans page active. */}
          <Suspense fallback={<NavLinks pathname={null} />}>
            <ActiveLinks />
          </Suspense>
          <div className="border-t border-line pt-4">
            <p className="px-4 text-sm text-ink-soft">Bientôt</p>
            <ul className="mt-1 flex flex-wrap gap-x-4 px-4">
              {SOON.map((label) => (
                <li key={label} className="text-ink-soft/60 line-through decoration-pink/70 decoration-2">
                  {label}
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-auto border-t border-line pt-3">{children}</div>
        </div>
      </nav>
    </>
  );
}
