"use client";

import { useActionState } from "react";
import { createPlanAction } from "./actions";

const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

export function PlanForm({ days, longDay, submitLabel }: { days: number[]; longDay: number; submitLabel: string }) {
  const [state, action, pending] = useActionState(createPlanAction, {});
  // Après un envoi, on réaffiche ce qui a été choisi (React remet le formulaire à zéro).
  const picked = state.days ?? days;
  const long = state.longDay || longDay;

  return (
    <form action={action} className="flex flex-col gap-4">
      <fieldset>
        <legend className="mb-2 text-sm font-bold tracking-[2px] text-ink-soft">JOURS DE COURSE (2 À 5)</legend>
        <div className="flex flex-wrap gap-2">
          {DAYS.map((d, i) => (
            <label key={d} className="cursor-pointer">
              <input
                type="checkbox"
                name="days"
                value={i + 1}
                defaultChecked={picked.includes(i + 1)}
                className="peer sr-only"
              />
              <span className="flex min-h-11 items-center border border-line px-3.5 text-sm font-bold tracking-[1px] uppercase peer-checked:border-cyan peer-checked:bg-cyan peer-checked:text-night peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cyan hover:border-cyan">
                {d}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="longDay" className="text-sm font-bold tracking-[2px] text-ink-soft">
            JOUR DE LA SORTIE LONGUE
          </label>
          <select
            key={long}
            id="longDay"
            name="longDay"
            defaultValue={long}
            className="min-h-11 border border-line bg-night px-3 text-[17px] text-ink [color-scheme:dark] focus:border-cyan focus:outline-none"
          >
            {DAYS.map((d, i) => (
              <option key={d} value={i + 1}>
                {d}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 cursor-pointer bg-pink px-6 text-sm font-bold tracking-[2px] text-night shadow-[0_0_14px_var(--color-pink)] disabled:cursor-wait disabled:opacity-60"
        >
          {pending ? "CRÉATION…" : submitLabel}
        </button>
      </div>
      <p role="status" className={`text-sm empty:hidden ${state.ok === false ? "text-pink" : "text-green"}`}>
        {pending ? "" : state.message}
      </p>
    </form>
  );
}
