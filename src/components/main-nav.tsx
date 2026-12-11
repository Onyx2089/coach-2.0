"use client";

import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Écrans visibles par tous, par catégorie. Config, réservé au propriétaire, est dans `ConfigLink`. */
const GROUPS = [
  { title: null, links: [{ href: "/", label: "Dashboard" }] },
  {
    title: "Entraînement",
    links: [
      { href: "/plan", label: "Plan" },
      { href: "/courses", label: "Courses" },
      { href: "/trouver", label: "Trouver une course" },
      { href: "/zones", label: "Zones" },
      { href: "/nutrition", label: "Nutrition" },
    ],
  },
  {
    title: "Séances",
    links: [
      { href: "/historique", label: "Historique" },
      { href: "/rapports", label: "Rapports" },
    ],
  },
  {
    title: "Progrès",
    links: [
      { href: "/progression", label: "Progression" },
      { href: "/records", label: "Records" },
    ],
  },
];

/** Repris dans globals.css, pour bloquer le défilement de la page quand le menu est ouvert. */
const MENU_ID = "menu-principal";
const closeMenu = () => document.getElementById(MENU_ID)?.hidePopover();

function isCurrent(pathname: string | null, href: string) {
  if (pathname === null) return false;
  if (href === "/") return pathname === "/";
  // Séance et Ressenti ne sont pas dans le menu : ils s'ouvrent depuis une séance.
  return pathname.startsWith(href) || (href === "/historique" && /^\/(seance|ressenti)/.test(pathname));
}

function NavItem({ href, label, pathname }: { href: string; label: string; pathname: string | null }) {
  const current = isCurrent(pathname, href);
  return (
    <Link
      href={href}
      onClick={closeMenu}
      aria-current={current ? "page" : undefined}
      className={`flex min-h-11 items-center border-l-[3px] px-4 text-xl font-bold no-underline ${
        current
          ? "border-cyan bg-cyan/10 text-cyan hover:text-cyan"
          : "border-transparent text-ink hover:border-pink hover:bg-pink/10 hover:text-ink"
      }`}
    >
      {label}
    </Link>
  );
}

function NavGroup({ title, links, pathname }: (typeof GROUPS)[number] & { pathname: string | null }) {
  return (
    <div>
      {title && <h2 className="mb-1 px-4 font-display text-xs tracking-[3px] text-pink uppercase">{title}</h2>}
      <ul aria-label={title ?? undefined} className="flex flex-col">
        {links.map((link) => (
          <li key={link.href}>
            <NavItem {...link} pathname={pathname} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Catégorie à part : les invités ne l'ont pas. À placer sous <Suspense>. */
export function ConfigLink() {
  return <NavGroup title="Réglages" links={[{ href: "/config", label: "Config" }]} pathname={usePathname()} />;
}

function NavLinks({ pathname }: { pathname: string | null }) {
  return GROUPS.map((g) => <NavGroup key={g.links[0].href} {...g} pathname={pathname} />);
}

function ActiveLinks() {
  return <NavLinks pathname={usePathname()} />;
}

/**
 * Menu hamburger. L'attribut `popover` du navigateur gère l'ouverture, la touche Échap et le clic
 * à côté : il marche avant même le chargement du JavaScript.
 */
export function MainNav({ settings, children }: { settings?: ReactNode; children?: ReactNode }) {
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
        className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-[min(320px,86vw)] overflow-y-auto overscroll-contain border-0 border-l border-cyan bg-panel text-ink shadow-[0_0_28px_color-mix(in_srgb,var(--color-cyan)_40%,transparent)] backdrop:bg-night/75"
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
          {settings}
          <div className="mt-auto border-t border-line pt-3">{children}</div>
        </div>
      </nav>
    </>
  );
}
