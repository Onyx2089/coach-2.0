"use client";

import { useActionState } from "react";
import { syncNow, type SyncState } from "@/app/(app)/actions";

export function SyncButton() {
  const [state, action, pending] = useActionState<SyncState>(syncNow, {});

  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 cursor-pointer border border-cyan bg-transparent px-[18px] text-[15px] font-bold tracking-[2px] text-cyan transition-colors hover:bg-cyan/10 disabled:cursor-wait disabled:opacity-60"
      >
        {pending ? "SYNCHRO…" : "SYNCHRONISER"}
      </button>
      <span role="status" className={`text-sm ${state.ok === false ? "text-pink" : "text-ink-soft"}`}>
        {!pending && state.message}
      </span>
    </form>
  );
}
