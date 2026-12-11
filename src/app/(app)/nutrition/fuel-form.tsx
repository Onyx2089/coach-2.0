"use client";

import { useState } from "react";
import { mealText, mealTotal } from "@/lib/training/foods";
import {
  FUEL_DELAYS,
  FUEL_DURATIONS,
  FUEL_KINDS,
  fuelPlan,
  REFERENCE_KG,
  type FuelChoice,
  type FuelStep,
} from "@/lib/training/nutrition";

/** Formulaire et résultat : tout est calculé dans le navigateur, rien n'est enregistré. */
export function FuelForm({ initial }: { initial: FuelChoice }) {
  const [choice, setChoice] = useState(initial);
  const plan = fuelPlan(choice);
  const set = <K extends keyof FuelChoice>(key: K) => (value: FuelChoice[K]) => setChoice((c) => ({ ...c, [key]: value }));

  return (
    <>
      <div className="flex flex-col gap-4">
        <Choices legend="Ta séance" name="seance" options={FUEL_KINDS} value={choice.kind} onChange={set("kind")} />
        <Choices legend="Durée prévue" name="duree" options={FUEL_DURATIONS} value={choice.minutes} onChange={set("minutes")} />
        <Choices legend="Temps pour manger avant" name="avant" options={FUEL_DELAYS} value={choice.delay} onChange={set("delay")} />
      </div>
      <div aria-live="polite" className="flex flex-col gap-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Step title="Avant" step={plan.before} color="var(--color-cyan)" />
          <Step title="Pendant" step={plan.during} color="var(--color-orange)" perHour />
          <Step title="Après" step={plan.after} color="var(--color-green)" />
        </div>
        <p className="leading-snug">
          <strong>Boire :</strong> pendant, quelques gorgées toutes les 15 à 20 min, selon ta soif (environ 500 ml par
          heure, plus s’il fait chaud). Après, bois régulièrement jusqu’à ce que tes urines soient claires.
        </p>
        {plan.race.map((t) => (
          <p key={t} className="border-l-[3px] border-yellow bg-yellow/[0.07] px-4 py-3 leading-snug">
            {t}
          </p>
        ))}
        <p className="text-[15px] text-ink-soft">
          Quantités pour environ {REFERENCE_KG} kg. Si tu pèses plus ou moins, ajuste un peu les portions.
        </p>
      </div>
    </>
  );
}

function Choices<T extends string | number>({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  options: readonly { key: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-bold tracking-[2px] text-ink-soft uppercase">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.key} className="cursor-pointer">
            <input
              type="radio"
              name={name}
              value={o.key}
              checked={o.key === value}
              onChange={() => onChange(o.key)}
              className="peer sr-only"
            />
            <span className="flex min-h-11 items-center border border-line px-3.5 font-bold peer-checked:border-cyan peer-checked:bg-cyan peer-checked:text-night peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cyan hover:border-cyan">
              {o.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Step({ title, step, color, perHour = false }: { title: string; step: FuelStep; color: string; perHour?: boolean }) {
  return (
    <section className="flex flex-col gap-2 border border-line border-t-[3px] p-4" style={{ borderTopColor: color }}>
      <h3 className="text-[17px] font-bold tracking-[1px]" style={{ color }}>
        {title}
      </h3>
      <p>
        <span className="font-display text-[28px] leading-none font-extrabold">{step.carbs === null ? "—" : `≈ ${step.carbs} g`}</span>
        {step.carbs !== null && (
          <span className="block text-ink-soft">
            de glucides{perHour && " par heure"}
            {step.protein !== undefined && ` et ${step.protein} g de protéines`}
          </span>
        )}
      </p>
      <p className="leading-snug">{step.tip}</p>
      {step.meals.length > 0 && (
        <>
          <h4 className="mt-1 text-sm font-bold text-ink-soft">Au choix{perHour && ", chaque heure"}</h4>
          <ul className="flex flex-col gap-2 leading-snug">
            {step.meals.map((meal) => (
              <li key={mealText(meal)} className="border-l-2 pl-3" style={{ borderColor: color }}>
                {mealText(meal)}{" "}
                <span className="whitespace-nowrap text-ink-soft">({Math.round(mealTotal(meal, "carbs"))} g)</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
