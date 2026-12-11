import type { Metadata } from "next";
import { Suspense, type CSSProperties } from "react";
import Link from "next/link";
import { Block, Ghost, Loading, times, Txt } from "@/components/skeleton";
import { formatKm } from "@/lib/format";
import { getNutritionPage, type LastRun } from "@/lib/nutrition";
import { SESSION_LABELS, sessionDay, sessionName } from "@/lib/training/labels";
import {
  choiceFor,
  drinkAfter,
  FUEL_DELAYS,
  FUEL_DURATIONS,
  FUEL_KINDS,
  isDemanding,
  LIGHT_MEALS,
  RECOVERY_MEALS,
} from "@/lib/training/nutrition";
import { FoodBank } from "./food-bank";
import { FuelForm } from "./fuel-form";

export const metadata: Metadata = { title: "Nutrition" };

const glow = (color: string) => ({ "--glow": color }) as CSSProperties;
const nf = new Intl.NumberFormat("fr-FR");
const SECTION = "panel flex flex-col gap-4 p-[18px] sm:p-[22px]";
const TITLE = "font-display text-base tracking-[3px]";

export default function NutritionPage() {
  return (
    <main className="flex flex-col gap-6">
      <h1 className="glitch font-display text-[34px] tracking-[2px] text-white sm:text-[40px]">NUTRITION</h1>
      <Suspense fallback={<NutritionSkeleton />}>
        <Nutrition />
      </Suspense>
    </main>
  );
}

async function Nutrition() {
  const { next, lastRun } = await getNutritionPage();
  return (
    <>
      <section className={SECTION}>
        <div>
          <h2 className={`${TITLE} text-cyan`}>MANGER // AUTOUR DE LA SÉANCE</h2>
          <p className="mt-1.5 leading-snug text-ink-soft">
            {next
              ? `Réglé sur ta prochaine séance : ${sessionName(next).toLowerCase()}, ${sessionDay(next.date).toLowerCase()}. Change ce que tu veux.`
              : "Choisis ta séance pour savoir quoi manger avant, pendant et après."}
          </p>
        </div>
        <FuelForm initial={next ? choiceFor(next.type, next.estimatedS) : { kind: "footing", minutes: 45, delay: "2h" }} />
      </section>
      <section className={SECTION} style={glow("var(--color-violet-light)")}>
        <h2 className={`${TITLE} text-violet-light`}>BANQUE // D’ALIMENTS</h2>
        <FoodBank />
      </section>
      {lastRun && <AfterRun run={lastRun} />}
      <p className="text-[15px] text-ink-soft">
        Ce sont des repères généraux et des valeurs moyennes, pas un avis médical. En cas de diabète, d’allergie, de
        maladie ou de rapport difficile à la nourriture, demande conseil à un médecin ou à un diététicien.
      </p>
    </>
  );
}

function AfterRun({ run }: { run: LastRun }) {
  const demanding = isDemanding(run.durationS, run.hardPct);
  const drink = run.waterMl ? drinkAfter(run.waterMl) : null;
  return (
    <section className={SECTION} style={glow("var(--color-green)")}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className={`${TITLE} text-green`}>DERNIÈRE // SORTIE</h2>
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

function NutritionSkeleton() {
  const choices = [
    { legend: "Ta séance", options: FUEL_KINDS },
    { legend: "Durée prévue", options: FUEL_DURATIONS },
    { legend: "Temps pour manger avant", options: FUEL_DELAYS },
  ];
  return (
    <Loading label="Chargement des conseils">
      <section className={SECTION}>
        <div>
          <h2 className={`${TITLE} text-cyan`}>MANGER // AUTOUR DE LA SÉANCE</h2>
          <p className="mt-1.5 leading-snug">
            <Txt n={80} />
          </p>
        </div>
        <div className="flex flex-col gap-4">
          {choices.map((c) => (
            <div key={c.legend}>
              <p className="mb-2 text-sm font-bold tracking-[2px] text-ink-soft uppercase">{c.legend}</p>
              <div className="flex flex-wrap gap-2">
                {c.options.map((o) => (
                  <Ghost key={o.key} className="px-3.5">
                    {o.label}
                  </Ghost>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {["Avant", "Pendant", "Après"].map((title) => (
            <div key={title} className="flex flex-col gap-2 border border-line border-t-[3px] p-4">
              <p className="text-[17px] font-bold tracking-[1px]">{title}</p>
              <p className="text-[28px] leading-none">
                <Txt n={6} />
              </p>
              <p className="leading-snug">
                <Txt n={90} />
              </p>
              <p className="leading-snug">
                <Txt n={110} />
              </p>
            </div>
          ))}
        </div>
      </section>
      <section className={SECTION} style={glow("var(--color-violet-light)")}>
        <h2 className={`${TITLE} text-violet-light`}>BANQUE // D’ALIMENTS</h2>
        <Block className="h-11" />
        {times(8, (i) => (
          <p key={i} className="border-t border-line pt-2">
            <Txt n={30} />
          </p>
        ))}
      </section>
      <section className={SECTION} style={glow("var(--color-green)")}>
        <h2 className={`${TITLE} text-green`}>DERNIÈRE // SORTIE</h2>
        <div className="grid grid-cols-2 gap-3">
          {["Dépense", "Eau perdue"].map((label) => (
            <div key={label} className="border border-line p-3">
              <p className="text-[13px] tracking-[2px] text-ink-soft uppercase">{label}</p>
              <p className="font-display text-[20px] font-extrabold sm:text-[26px]">
                <Txt n={7} />
              </p>
            </div>
          ))}
        </div>
        <p className="leading-snug">
          <Txt n={150} />
        </p>
      </section>
    </Loading>
  );
}
