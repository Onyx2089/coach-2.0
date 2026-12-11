"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

/** Relance les calculs de la page. N'écrit rien : les invités peuvent s'en servir. */
export function RefreshButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => router.refresh())}
      className="min-h-11 cursor-pointer border border-cyan px-4 text-sm font-bold tracking-[2px] text-cyan hover:bg-cyan/10 disabled:cursor-wait disabled:opacity-60"
    >
      {pending ? pendingLabel : label}
    </button>
  );
}
