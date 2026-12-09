import Link from "next/link";
import { MainNav } from "@/components/main-nav";
import { logout } from "../login/actions";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-6">
      <header className="flex items-center justify-between gap-4">
        <Link
          href="/"
          aria-label="Foulée, retour au dashboard"
          className="flex min-h-11 items-center font-display text-[26px] font-extrabold tracking-[3px] text-pink no-underline [text-shadow:0_0_12px_var(--color-pink)] hover:text-pink"
        >
          FOULÉE//
        </Link>
        <MainNav>
          <form action={logout}>
            <button
              type="submit"
              className="min-h-11 w-full cursor-pointer px-4 text-left font-bold text-ink-soft hover:text-pink"
            >
              Quitter
            </button>
          </form>
        </MainNav>
      </header>
      {children}
    </div>
  );
}
