import { MainNav } from "@/components/main-nav";
import { logout } from "../login/actions";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="font-display text-[26px] font-extrabold tracking-[3px] text-pink [text-shadow:0_0_12px_var(--color-pink)]">
          FOULÉE//
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <MainNav />
          <form action={logout}>
            <button
              type="submit"
              className="min-h-11 cursor-pointer text-sm font-bold tracking-[2px] text-ink-soft uppercase hover:text-pink"
            >
              Quitter
            </button>
          </form>
        </div>
      </header>
      {children}
    </div>
  );
}
