"use client";

import { useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { VIEWS, type ViewKey } from "./views";

type Props = {
  initial: ViewKey;
  /** Chiffre clé de chaque onglet. */
  figures: Record<ViewKey, { value: string; caption: string }>;
  periods: { key: string; label: string; current: boolean }[];
  panels: Record<ViewKey, ReactNode>;
};

/**
 * Les trois vues sont déjà dans la page : passer de l'une à l'autre est immédiat. Les onglets sont
 * de vrais liens, pour qu'un appui marche avant le chargement du JavaScript.
 */
export function ProgressTabs({ initial, figures, periods, panels }: Props) {
  const [view, setView] = useState(initial);
  const tabs = useRef<Partial<Record<ViewKey, HTMLAnchorElement | null>>>({});

  const select = (key: ViewKey) => {
    setView(key);
    // Garde l'onglet si la page est rechargée ou partagée.
    const url = new URL(window.location.href);
    url.searchParams.set("vue", key);
    window.history.replaceState(null, "", url);
  };
  const onClick = (e: MouseEvent, key: ViewKey) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return; // nouvel onglet du navigateur
    e.preventDefault();
    select(key);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const i = VIEWS.findIndex((v) => v.key === view);
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: VIEWS.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const { key } = VIEWS[(to + VIEWS.length) % VIEWS.length];
    select(key);
    tabs.current[key]?.focus();
  };

  const period = periods.find((p) => p.current)?.key;

  return (
    <>
      <div role="tablist" aria-label="Ta progression" onKeyDown={onKeyDown} className="grid grid-cols-3 gap-2 sm:gap-4">
        {VIEWS.map(({ key, label, color }) => {
          const on = key === view;
          return (
            <Link
              key={key}
              ref={(el) => {
                tabs.current[key] = el;
              }}
              href={`/progression?vue=${key}&periode=${period}`}
              prefetch={false}
              role="tab"
              id={`onglet-${key}`}
              aria-selected={on}
              aria-controls={`vue-${key}`}
              tabIndex={on ? 0 : -1}
              onClick={(e) => onClick(e, key)}
              style={{ ["--tab" as string]: color }}
              className={`flex min-w-0 flex-col gap-1.5 border p-2.5 no-underline sm:p-4 ${
                on
                  ? "border-(--tab) bg-[color-mix(in_srgb,var(--tab)_14%,var(--color-panel))] shadow-[0_0_18px_color-mix(in_srgb,var(--tab)_33%,transparent)]"
                  : "border-[color-mix(in_srgb,var(--tab)_50%,transparent)] bg-panel/80 hover:border-(--tab)"
              }`}
            >
              <span className={`text-[13px] font-bold uppercase sm:text-sm sm:tracking-[2px] ${on ? "text-(--tab)" : "text-ink-soft"}`}>{label}</span>
              <span className="font-display text-[22px] leading-none font-extrabold text-ink sm:text-[34px]">{figures[key].value}</span>
              <span className="text-[13px] leading-tight text-ink-soft sm:text-base">{figures[key].caption}</span>
            </Link>
          );
        })}
      </div>

      {VIEWS.map(({ key, question, dated }) => (
        <div key={key} role="tabpanel" id={`vue-${key}`} aria-labelledby={`onglet-${key}`} hidden={key !== view}>
          <div className="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">{question}</h2>
            {dated && (
              <nav aria-label="Période" className="flex gap-2">
                {periods.map((p) => (
                  <Link
                    key={p.key}
                    href={`/progression?vue=${key}&periode=${p.key}`}
                    scroll={false}
                    aria-current={p.current ? "page" : undefined}
                    className={`flex min-h-11 items-center border px-3.5 text-sm font-bold tracking-[2px] no-underline ${
                      p.current ? "border-cyan bg-cyan text-night hover:text-night" : "border-line text-ink hover:border-cyan hover:text-ink"
                    }`}
                  >
                    {p.label}
                  </Link>
                ))}
              </nav>
            )}
          </div>
          {panels[key]}
        </div>
      ))}
    </>
  );
}
