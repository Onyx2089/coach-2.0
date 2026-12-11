import type { Metadata } from "next";
import { Suspense } from "react";
import { Block, Ghost, Loading, times, Txt } from "@/components/skeleton";
import { isOwner } from "@/lib/auth";
import { plannedBase } from "@/lib/plan";
import { getRaces } from "@/lib/races";
import { FINDER_DISTANCES, monthsFrom } from "@/lib/training/race-finder";
import { Finder } from "./finder";

export const metadata: Metadata = { title: "Trouver une course" };

export default function FindRacePage() {
  return (
    <main className="flex flex-col gap-6">
      <h1 className="glitch font-display text-[34px] tracking-[2px] text-white sm:text-[40px]">FIND_RACE</h1>
      <Suspense fallback={<FinderSkeleton />}>
        <FindRace />
      </Suspense>
    </main>
  );
}

async function FindRace() {
  const [{ races, today }, base, canAdd] = await Promise.all([getRaces(), plannedBase(), isOwner()]);
  return (
    <Finder
      today={today}
      months={monthsFrom(today, 13)}
      // Les courses passées comptent aussi, pour la récupération.
      races={races.map((r) => ({ name: r.name, date: r.date, distanceM: r.distanceM, timed: r.targetTimeS !== null, main: r.main }))}
      longRuns={(base?.sessions ?? []).filter((s) => s.type === "sortie_longue").map((s) => ({ date: s.date, distanceM: s.distanceM }))}
      canAdd={canAdd}
    />
  );
}

function FinderSkeleton() {
  const label = "text-sm font-bold tracking-[2px] text-ink-soft uppercase";
  return (
    <Loading label="Chargement de la recherche" className="flex flex-wrap items-start gap-5">
      <section className="panel flex min-w-0 flex-[1_1_380px] flex-col gap-5 p-[18px] sm:p-[22px]">
        <h2 className="font-display text-base tracking-[3px] text-cyan">CHERCHER // UNE COURSE</h2>
        <div>
          <p className={`mb-2 ${label}`}>Distance</p>
          <div className="flex flex-wrap gap-2">
            {FINDER_DISTANCES.map((d) => (
              <Ghost key={d.key} className="px-3.5">
                {d.label}
              </Ghost>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {["Zone", "Mois"].map((t) => (
            <div key={t} className="flex flex-col gap-1.5">
              <p className={label}>{t}</p>
              <Block className="h-11" />
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <Ghost>OUVRIR FINISHERS ↗</Ghost>
          <p className="leading-snug">
            <Txt n={60} />
          </p>
        </div>
      </section>
      <section
        className="panel flex min-w-0 flex-[1_1_380px] flex-col gap-3 p-[18px] sm:p-[22px]"
        style={{ ["--glow" as string]: "var(--color-violet-light)" }}
      >
        <h2 className="font-display text-base tracking-[3px] text-violet-light">QUEL // WEEK-END ?</h2>
        <p className="leading-snug">
          <Txt n={70} />
        </p>
        {times(4, (i) => (
          <div key={i} className="flex flex-col gap-0.5 border border-l-[3px] border-line px-3.5 py-2.5">
            <p className="text-lg">
              <Txt n={30} />
            </p>
            <p className="leading-snug">
              <Txt n={45} />
            </p>
          </div>
        ))}
      </section>
    </Loading>
  );
}
