import type { Metadata } from "next";
import { Suspense, type CSSProperties } from "react";
import Link from "next/link";
import { Ghost, Loading, Txt } from "@/components/skeleton";
import { dayAsDate } from "@/lib/dates";
import { formatDuration, formatKm } from "@/lib/format";
import { getNutritionPage, type FuelRace, type LastRun } from "@/lib/nutrition";
import type { PlanSession } from "@/lib/plan";
import { SESSION_LABELS, sessionDay, sessionSize } from "@/lib/training/labels";
import { drinkAfter, isDemanding, LIGHT_MEALS, racePrep, RECOVERY_MEALS, sessionFuel, type FuelStep } from "@/lib/training/nutrition";

export const metadata: Metadata = { title: "Nutrition" };

const glow = (color: string) => ({ "--glow": color }) as CSSProperties;
const nf = new Intl.NumberFormat("fr-FR");
const dateFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

const longDate = (ymd: string) => dateFmt.format(dayAsDate(ymd)).replace(/ 1 /, " 1er ");

function daysLeft(today: string, ymd: string) {
  const n = Math.round((dayAsDate(ymd).getTime() - dayAsDate(today).getTime()) / 86400000);
  return n === 0 ? "aujourd’hui" : n === 1 ? "demain" : `dans ${n} jours`;
}

export default function NutritionPage({ searchParams }: PageProps<"/nutrition">) {
  return (
    <main className="flex flex-col gap-6">
      <h1 className="glitch font-display text-[34px] tracking-[2px] text-white sm:text-[40px]">NUTRITION</h1>
      <Suspense fallback={<NutritionSkeleton />}>
        <Nutrition searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Nutrition({ searchParams }: { searchParams: PageProps<"/nutrition">["searchParams"] }) {
  const { course } = await searchParams;
  const { today, next, lastRun, races } = await getNutritionPage();
  const race = races.find((r) => String(r.id) === course) ?? races[0] ?? null;

  return (
    <>
      <NextSession session={next} today={today} />
      {lastRun && <AfterRun run={lastRun} />}
      <RacePrep races={races} race={race} today={today} />
      <p className="text-[15px] text-ink-soft">
        Ce sont des repères généraux, pas un avis médical. En cas de diabète, d’allergie, de maladie ou de rapport
        difficile à la nourriture, demande conseil à un médecin ou à un diététicien.
      </p>
    </>
  );
}

function Steps({ steps, color }: { steps: FuelStep[]; color: string }) {
  return (
    <ol className="grid grid-cols-1 gap-3 md:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
      {steps.map((s) => (
        <li key={s.title} className="border border-line border-t-[3px] p-4" style={{ borderTopColor: color }}>
          <h3 className="mb-2 text-[17px] font-bold tracking-[1px]" style={{ color }}>
            {s.title}
          </h3>
          <ul className="flex flex-col gap-2 leading-snug">
            {s.tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function NextSession({ session: s, today }: { session: PlanSession | null; today: string }) {
  const color = "var(--color-cyan)";
  return (
    <section className="panel flex flex-col gap-4 p-[18px] sm:p-[22px]" style={glow(color)}>
      <h2 className="font-display text-base tracking-[3px] text-cyan">PROCHAINE // SÉANCE</h2>
      {!s ? (
        <p>
          Pas de séance prévue. Crée ton plan dans l’écran <Link href="/plan">Plan</Link> pour avoir des conseils adaptés.
        </p>
      ) : (
        <>
          <p className="text-xl font-bold">
            {s.race?.name ?? SESSION_LABELS[s.type]} {sessionSize(s.targetDurationS, s.targetDistanceM)}
            <span className="block text-base font-semibold text-ink-soft">
              <span className="inline-block first-letter:uppercase">{longDate(s.date)}</span>,{" "}
              {daysLeft(today, s.date)}
              {s.targetDurationS !== null && ` · environ ${formatKm(s.targetDistanceM)}`}
            </span>
          </p>
          {s.type === "course" ? (
            <p>C’est une course : suis la préparation plus bas.</p>
          ) : (
            <Steps steps={sessionFuel(s.type, s.estimatedS)} color={color} />
          )}
        </>
      )}
    </section>
  );
}

function AfterRun({ run }: { run: LastRun }) {
  const demanding = isDemanding(run.durationS, run.hardPct);
  const drink = run.waterMl ? drinkAfter(run.waterMl) : null;
  return (
    <section className="panel flex flex-col gap-4 p-[18px] sm:p-[22px]" style={glow("var(--color-green)")}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="font-display text-base tracking-[3px] text-green">DERNIÈRE // SORTIE</h2>
        <Link href={`/seance/${run.id}`} className="inline-flex min-h-11 items-center">
          {sessionDay(run.date)} · {SESSION_LABELS[run.type]} {formatKm(run.distanceM)} ›
        </Link>
      </div>
      {(run.calories || drink) && (
        <dl className="grid grid-cols-2 gap-3">
          {run.calories && (
            <div className="border border-line p-3">
              <dt className="text-[13px] tracking-[2px] text-ink-soft uppercase">Dépense</dt>
              <dd className="font-display text-[20px] font-extrabold sm:text-[26px]">{nf.format(run.calories)} kcal</dd>
            </div>
          )}
          {run.waterMl && (
            <div className="border border-line p-3">
              <dt className="text-[13px] tracking-[2px] text-ink-soft uppercase">Eau perdue</dt>
              <dd className="font-display text-[20px] font-extrabold sm:text-[26px]">{nf.format(run.waterMl)} ml</dd>
            </div>
          )}
        </dl>
      )}
      <p className="leading-snug">
        {demanding
          ? "Elle était longue ou intense. Après une sortie de ce genre, prends un vrai repas dans les 2 h, avec des féculents et des protéines"
          : "Elle était courte et facile. Après une sortie de ce genre, ton repas habituel suffit"}
        {drink ? `, et bois ${drink.from} à ${drink.to} ml dans les heures qui suivent.` : "."}
      </p>
      <div>
        <h3 className="mb-1.5 font-bold text-green">Idées de repas</h3>
        <ul className="flex flex-wrap gap-2">
          {(demanding ? RECOVERY_MEALS : LIGHT_MEALS).map((m) => (
            <li key={m} className="border border-line px-3 py-1.5">
              {m}
            </li>
          ))}
        </ul>
      </div>
      {(run.calories || drink) && (
        <p className="text-[15px] text-ink-soft">
          Dépense et eau sont estimées par ta montre, avec une bonne marge d’erreur. Ce n’est pas un compte à rattraper :
          mange à ta faim.
        </p>
      )}
    </section>
  );
}

function RacePrep({ races, race, today }: { races: FuelRace[]; race: FuelRace | null; today: string }) {
  const color = "var(--color-yellow)";
  return (
    <section className="panel flex flex-col gap-4 p-[18px] sm:p-[22px]" style={glow(color)}>
      <h2 className="font-display text-base tracking-[3px] text-yellow">PRÉPARER // MES COURSES</h2>
      {!race ? (
        <p>
          Aucune course à venir. Ajoute-en une dans l’écran <Link href="/courses">Courses</Link>.
        </p>
      ) : (
        <>
          {races.length > 1 && (
            <nav aria-label="Choisir une course">
              <ul className="flex flex-wrap gap-2">
                {races.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/nutrition?course=${r.id}`}
                      scroll={false}
                      aria-current={r.id === race.id ? "true" : undefined}
                      className={`flex min-h-11 items-center border px-4 py-1.5 font-bold no-underline ${
                        r.id === race.id
                          ? "border-yellow bg-yellow text-night hover:text-night"
                          : "border-line text-ink hover:border-yellow hover:text-ink"
                      }`}
                    >
                      {r.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          <p className="text-xl font-bold [overflow-wrap:anywhere]">
            {race.name} · {formatKm(race.distanceM)}
            <span className="block text-base font-semibold text-ink-soft">
              <span className="inline-block first-letter:uppercase">{longDate(race.date)}</span>,{" "}
              {daysLeft(today, race.date)} · {race.targetTimeS ? "objectif" : "environ"} {formatDuration(race.durationS)}
            </span>
          </p>
          <Steps steps={racePrep(race.durationS)} color={color} />
          <p className="border-l-[3px] border-yellow bg-yellow/[0.07] px-4 py-3 leading-snug">
            <strong>Rien de nouveau le jour J.</strong> Essaie d’abord le petit-déjeuner, la boisson et les gels pendant tes
            sorties longues.
          </p>
        </>
      )}
    </section>
  );
}

function StepsSkeleton({ tips, color }: { tips: number[][]; color: string }) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
      {tips.map((list, i) => (
        <div key={i} className="border border-line border-t-[3px] p-4" style={{ borderTopColor: color }}>
          <p className="mb-2 text-[17px] font-bold tracking-[1px]">
            <Txt n={10} />
          </p>
          <div className="flex flex-col gap-2 leading-snug">
            {list.map((n, k) => (
              <p key={k}>
                <Txt n={n} />
              </p>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function NutritionSkeleton() {
  const section = "panel flex flex-col gap-4 p-[18px] sm:p-[22px]";
  const title = "font-display text-base tracking-[3px]";
  const figure = "font-display text-[20px] font-extrabold sm:text-[26px]";
  return (
    <Loading label="Chargement des conseils">
      <section className={section} style={glow("var(--color-cyan)")}>
        <h2 className={`${title} text-cyan`}>PROCHAINE // SÉANCE</h2>
        <p className="text-xl font-bold">
          <Txt n={15} />
          <span className="block text-base">
            <Txt n={44} />
          </span>
        </p>
        <StepsSkeleton tips={[[70, 62], [65], [60, 55]]} color="var(--color-cyan)" />
      </section>
      <section className={section} style={glow("var(--color-green)")}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className={`${title} text-green`}>DERNIÈRE // SORTIE</h2>
          <p className="inline-flex min-h-11 items-center">
            <Txt n={28} />
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {["Dépense", "Eau perdue"].map((label) => (
            <div key={label} className="border border-line p-3">
              <p className="text-[13px] tracking-[2px] text-ink-soft uppercase">{label}</p>
              <p className={figure}>
                <Txt n={7} />
              </p>
            </div>
          ))}
        </div>
        <p className="leading-snug">
          <Txt n={150} />
        </p>
        <div>
          <h3 className="mb-1.5 font-bold text-green">Idées de repas</h3>
          <div className="flex flex-wrap gap-2">
            {[18, 22, 30].map((n) => (
              <p key={n} className="border border-line px-3 py-1.5">
                <Txt n={n} />
              </p>
            ))}
          </div>
        </div>
        <p className="text-[15px]">
          <Txt n={130} />
        </p>
      </section>
      <section className={section} style={glow("var(--color-yellow)")}>
        <h2 className={`${title} text-yellow`}>PRÉPARER // MES COURSES</h2>
        <div className="flex flex-wrap gap-2">
          <Ghost className="px-4">Course principale</Ghost>
          <Ghost className="px-4">Autre course</Ghost>
        </div>
        <p className="text-xl font-bold">
          <Txt n={28} />
          <span className="block text-base">
            <Txt n={56} />
          </span>
        </p>
        <StepsSkeleton tips={[[95, 70, 55], [110, 90, 50], [55, 85], [75, 65]]} color="var(--color-yellow)" />
      </section>
    </Loading>
  );
}
