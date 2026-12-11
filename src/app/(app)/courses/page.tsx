import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { OwnerOnly } from "@/components/owner-only";
import { Block, Ghost, Loading, times, Txt } from "@/components/skeleton";
import { dayAsDate } from "@/lib/dates";
import { formatDuration, formatPace } from "@/lib/format";
import { getRaces, type Race } from "@/lib/races";
import { FINDER_DISTANCES } from "@/lib/training/race-finder";
import { dayDiff } from "@/lib/training/races";
import { deleteRaceAction } from "./actions";
import { RaceForm } from "./race-form";

export const metadata: Metadata = { title: "Courses" };

const fullDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "UTC" });
const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export default function RacesPage({ searchParams }: PageProps<"/courses">) {
  return (
    <main className="flex flex-col gap-6">
      <h1 className="glitch font-display text-[40px] tracking-[2px] text-white">COURSES</h1>
      <Suspense fallback={<RacesSkeleton />}>
        <Races searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Races({ searchParams }: Pick<PageProps<"/courses">, "searchParams">) {
  const { modifier, distance } = await searchParams;
  const { races, today } = await getRaces();
  const editing = races.find((r) => String(r.id) === modifier) ?? null;
  // Distance choisie dans l'écran « Trouver une course ».
  const wanted = FINDER_DISTANCES.find((d) => String(d.key) === distance)?.key;
  const upcoming = races.filter((r) => r.date >= today);
  const past = races.filter((r) => r.date < today).reverse();

  return (
    <div className="flex flex-wrap items-start gap-5">
      <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-5">
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-base tracking-[3px] text-cyan">À VENIR</h2>
          {upcoming.length === 0 && <p className="panel-plain p-[18px]">Aucune course prévue.</p>}
          <ul className="flex flex-col gap-3">
            {upcoming.map((r) => (
              <RaceCard key={r.id} race={r} today={today} />
            ))}
          </ul>
          <Link href="/trouver" className="inline-flex min-h-11 items-center self-start">
            Trouver une course ›
          </Link>
        </section>
        {past.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="font-display text-base tracking-[3px] text-ink-soft">PASSÉES</h2>
            <ul className="flex flex-col gap-3">
              {past.map((r) => (
                <RaceCard key={r.id} race={r} today={today} />
              ))}
            </ul>
          </section>
        )}
      </div>
      <OwnerOnly>
        <div id="formulaire" className="min-w-0 flex-[1_1_420px] scroll-mt-4">
          <RaceForm key={editing?.id ?? `new-${wanted}`} race={editing} distanceM={wanted} today={today} />
        </div>
      </OwnerOnly>
    </div>
  );
}

function RaceCard({ race: r, today }: { race: Race; today: string }) {
  const left = dayDiff(today, r.date);
  const km = r.distanceM / 1000;
  return (
    <li
      className="panel flex flex-col gap-2 p-[18px]"
      style={{ ["--glow" as string]: r.main ? "var(--color-yellow)" : "var(--color-violet)" }}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <h3 className="text-xl font-bold [overflow-wrap:anywhere]">{r.name}</h3>
        <span className={`px-2.5 py-0.5 text-sm font-bold text-night ${r.main ? "bg-yellow" : "bg-violet-light"}`}>
          {r.main ? "Principale" : "Secondaire"}
        </span>
      </div>
      <p className="first-letter:uppercase">
        {fullDate.format(dayAsDate(r.date))}
        {left >= 0 && (
          <span className="text-ink-soft"> · {left === 0 ? "aujourd’hui" : left === 1 ? "demain" : `dans ${left} jours`}</span>
        )}
      </p>
      <p>
        <strong>{nf.format(km)} km</strong>
        <span className="text-ink-soft">
          {" · "}
          {r.targetTimeS ? `viser ${formatDuration(r.targetTimeS)} (${formatPace(r.targetTimeS / km)} /km)` : "la finir"}
        </span>
      </p>
      <OwnerOnly>
        <div className="flex flex-wrap items-start gap-2 border-t border-line pt-3">
          <Link
            href={`/courses?modifier=${r.id}#formulaire`}
            aria-label={`Modifier ${r.name}`}
            className="flex min-h-11 items-center border border-cyan px-4 text-sm font-bold tracking-[2px] text-cyan no-underline hover:bg-cyan/10 hover:text-cyan"
          >
            MODIFIER
          </Link>
          <details>
            <summary
              aria-label={`Supprimer ${r.name}`}
              className="flex min-h-11 cursor-pointer list-none items-center border border-line px-4 text-sm font-bold tracking-[2px] text-ink-soft hover:border-pink hover:text-pink"
            >
              SUPPRIMER
            </summary>
            <form action={deleteRaceAction} className="mt-2 flex flex-col items-start gap-2">
              <input type="hidden" name="id" value={r.id} />
              <p className="text-[15px]">
                {r.main
                  ? "C’est ta course principale : sans elle, l’écran Plan te proposera un plan de progression."
                  : "Les séances d’origine du plan reviendront."}
              </p>
              <button className="min-h-11 cursor-pointer bg-pink px-4 text-sm font-bold tracking-[2px] text-night">
                OUI, SUPPRIMER
              </button>
            </form>
          </details>
        </div>
      </OwnerOnly>
    </li>
  );
}

function RacesSkeleton() {
  return (
    <Loading label="Chargement des courses" className="flex flex-wrap items-start gap-5">
      <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-3">
        <h2 className="font-display text-base tracking-[3px] text-cyan">À VENIR</h2>
        {times(2, (i) => (
          <div
            key={i}
            className="panel flex flex-col gap-2 p-[18px]"
            style={{ ["--glow" as string]: i ? "var(--color-violet)" : "var(--color-yellow)" }}
          >
            <p className="text-xl font-bold">
              <Txt n={18} />
            </p>
            <p>
              <Txt n={40} />
            </p>
            <p>
              <Txt n={18} />
            </p>
            <div className="flex gap-2 border-t border-line pt-3">
              <Ghost className="px-4">MODIFIER</Ghost>
              <Ghost className="px-4">SUPPRIMER</Ghost>
            </div>
          </div>
        ))}
      </div>
      {/* Formulaire : deux champs, date et distance, importance, but, bouton. */}
      <div className="panel flex min-w-0 flex-[1_1_420px] flex-col gap-5 p-6">
        <h2 className="font-display text-base tracking-[3px]">
          <Txt n={22} />
        </h2>
        <Block className="h-[70px]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Block className="h-[70px]" />
          <Block className="h-[70px]" />
        </div>
        {times(2, (i) => (
          <div key={i} className="grid grid-cols-1 gap-2 pt-7 sm:grid-cols-2">
            <Block className="h-[70px]" />
            <Block className="h-[70px]" />
          </div>
        ))}
        <Ghost className="self-start px-6">VOIR L’EFFET SUR LE PLAN</Ghost>
      </div>
    </Loading>
  );
}
