import { Suspense } from "react";
import Link from "next/link";
import { ConfigLink, MainNav } from "@/components/main-nav";
import { OwnerOnly } from "@/components/owner-only";
import { logout } from "../login/actions";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-6">
      <header className="relative flex items-center justify-between gap-4">
        <Link
          href="/"
          aria-label="Coach 2.0, retour au dashboard"
          className="flex min-h-11 items-center font-display text-[22px] font-extrabold whitespace-nowrap sm:text-[26px] tracking-[3px] text-pink no-underline [text-shadow:0_0_12px_var(--color-pink)] hover:text-pink"
        >
          COACH 2.0
        </Link>
        <MainNav
          settings={
            <Suspense fallback={null}>
              <OwnerOnly>
                <ConfigLink />
              </OwnerOnly>
            </Suspense>
          }
        >
          <Suspense fallback={null}>
            <OwnerOnly
              fallback={
                <Link href="/login" className="flex min-h-11 items-center px-4 font-bold">
                  Se connecter autrement ›
                </Link>
              }
            >
              <form action={logout}>
                <button
                  type="submit"
                  className="min-h-11 w-full cursor-pointer px-4 text-left font-bold text-ink-soft hover:text-pink"
                >
                  Quitter
                </button>
              </form>
            </OwnerOnly>
          </Suspense>
        </MainNav>
        {/* Posé dans l'espace sous l'en-tête : son arrivée ne décale pas la page. */}
        <Suspense fallback={null}>
          <OwnerOnly
            fallback={
              <p className="absolute top-full left-0 -mt-1.5 flex items-center gap-2 text-[13px] leading-5 font-bold tracking-[1px] whitespace-nowrap text-yellow">
                <span aria-hidden="true" className="size-2 rounded-full bg-yellow shadow-[0_0_8px_var(--color-yellow)]" />
                MODE INVITÉ · LECTURE SEULE
              </p>
            }
          >
            {null}
          </OwnerOnly>
        </Suspense>
      </header>
      {children}
    </div>
  );
}
