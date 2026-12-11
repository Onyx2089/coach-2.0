"use client";

import { useId, useState, type ReactNode } from "react";

/** Contenu à déplier sur téléphone, toujours visible à partir de 768 px. */
export function MobileDisclosure({ openLabel, closeLabel, children }: { openLabel: string; closeLabel: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="mt-4 min-h-11 w-full cursor-pointer border border-cyan px-4 text-sm font-bold tracking-[2px] text-cyan hover:bg-cyan/10 md:hidden"
      >
        {open ? closeLabel : openLabel}
      </button>
      <div id={id} className={open ? "" : "max-md:hidden"}>
        {children}
      </div>
    </>
  );
}
