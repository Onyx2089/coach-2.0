import { Suspense } from "react";
import Link from "next/link";
import { ConfigLink, MainNav } from "@/components/main-nav";
import { OwnerOnly } from "@/components/owner-only";
import { logout } from "../login/actions";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-6">
      <header className="flex items-center justify-between gap-4">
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
                <>
                  <p className="px-4 pt-2 text-ink-soft">Mode invité · lecture seule</p>
                  <Link href="/login" className="flex min-h-11 items-center px-4 font-bold">
                    Se connecter autrement ›
                  </Link>
                </>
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
      </header>
      {children}
    </div>
  );
}
