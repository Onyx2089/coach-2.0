"use client";

import { useState } from "react";
import Link from "next/link";
import { Chips } from "@/components/chips";
import { dayAsDate } from "@/lib/dates";
import {
  FINDER_DISTANCES,
  finishersSearch,
  REGIONS,
  weekendsOf,
  type KnownRace,
  type LongRun,
  type Weekend,
} from "@/lib/training/race-finder";

const monthFmt = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const dayFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const monthName = (month: string) => monthFmt.format(dayAsDate(`${month}-01`));
/** « 3 et 4 avr. », « 31 oct. et 1 nov. » */
const weekendName = (w: Weekend) =>
  w.saturday.slice(0, 7) === w.sunday.slice(0, 7)
    ? `${Number(w.saturday.slice(8))} et ${dayFmt.format(dayAsDate(w.sunday))}`
    : `${dayFmt.format(dayAsDate(w.saturday))} et ${dayFmt.format(dayAsDate(w.sunday))}`;

const LEVELS = {
  bon: { label: "Bon moment", color: "var(--color-green)" },
  prudence: { label: "Prudence", color: "var(--color-yellow)" },
  eviter: { label: "À éviter", color: "var(--color-pink)" },
};

const select =
  "min-h-11 w-full min-w-0 border border-line bg-night px-3 text-[17px] text-ink [color-scheme:dark] focus:border-cyan focus:outline-none";
const label = "text-sm font-bold tracking-[2px] text-ink-soft uppercase";

type Props = { today: string; months: string[]; races: KnownRace[]; longRuns: LongRun[]; canAdd: boolean };

/** Tout se calcule dans le navigateur : rien n'est enregistré ni envoyé à Finishers. */
export function Finder({ today, months, races, longRuns, canAdd }: Props) {
  const [distance, setDistance] = useState<(typeof FINDER_DISTANCES)[number]["key"]>(10000);
  const [region, setRegion] = useState<string>("Île-de-France");
  const [month, setMonth] = useState(months[1]);
  const weekends = weekendsOf(month, today, distance, races, longRuns);
  const search = finishersSearch(distance, region, month);
  const distanceName = FINDER_DISTANCES.find((d) => d.key === distance)!.label;

  return (
    <div className="flex flex-wrap items-start gap-5">
      <section className="panel flex min-w-0 flex-[1_1_380px] flex-col gap-5 p-[18px] sm:p-[22px]">
        <h2 className="font-display text-base tracking-[3px] text-cyan">CHERCHER // UNE COURSE</h2>
        <Chips legend="Distance" name="distance" options={FINDER_DISTANCES} value={distance} onChange={setDistance} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="region" className={label}>
              Zone
            </label>
            <select id="region" value={region} onChange={(e) => setRegion(e.target.value)} className={select}>
              {REGIONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="mois" className={label}>
              Mois
            </label>
            <select id="mois" value={month} onChange={(e) => setMonth(e.target.value)} className={select}>
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthName(m)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <a
            href={search.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-11 items-center justify-center bg-cyan px-5 text-center text-sm font-bold tracking-[2px] text-night no-underline hover:bg-cyan-light hover:text-night"
          >
            OUVRIR FINISHERS ↗<span className="sr-only"> (nouvel onglet)</span>
          </a>
          <p className="leading-snug text-ink-soft">
            Filtres déjà réglés :{" "}
            <strong className="text-ink">
              {distanceName} · {search.zoneSet && `${region} · `}
              {monthName(month)}
            </strong>
            .
            {!search.zoneSet && (
              <>
                {" "}
                Sur leur site, choisis le lieu :{" "}
                <strong className="text-yellow">{region === "Toute la France" ? "France" : region}</strong>.
              </>
            )}
          </p>
          {canAdd && (
            <>
              <p className="leading-snug">Tu as trouvé ta course ? Ajoute-la pour que ton plan en tienne compte.</p>
              <Link
                href={`/courses?distance=${distance}#formulaire`}
                className="flex min-h-11 items-center justify-center border border-cyan px-5 text-center text-sm font-bold tracking-[2px] text-cyan no-underline hover:bg-cyan/10 hover:text-cyan"
              >
                AJOUTER MA COURSE ›
              </Link>
            </>
          )}
        </div>
      </section>

      <section
        className="panel flex min-w-0 flex-[1_1_380px] flex-col gap-3 p-[18px] sm:p-[22px]"
        style={{ ["--glow" as string]: "var(--color-violet-light)" }}
      >
        <h2 className="font-display text-base tracking-[3px] text-violet-light">QUEL // WEEK-END ?</h2>
        <p className="leading-snug text-ink-soft">
          Pour courir un {distanceName.toLowerCase()} en {monthName(month)}, selon ton plan et tes courses.
        </p>
        {weekends.length === 0 ? (
          <p>Plus de week-end ce mois-ci. Choisis le mois suivant.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {weekends.map((w) => (
              <li
                key={w.sunday}
                className="flex flex-col gap-0.5 border border-l-[3px] border-line px-3.5 py-2.5"
                style={{ borderLeftColor: LEVELS[w.level].color }}
              >
                <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-lg font-bold">{weekendName(w)}</span>
                  <span className="font-bold" style={{ color: LEVELS[w.level].color }}>
                    {LEVELS[w.level].label}
                  </span>
                </p>
                <p className="leading-snug text-ink-soft [overflow-wrap:anywhere]">{w.reason}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
