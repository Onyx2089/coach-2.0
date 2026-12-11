"use client";

import { startTransition, useActionState, useRef, useState, type FormEvent } from "react";
import { Choice } from "@/components/choice";
import { dayAsDate } from "@/lib/dates";
import { AIMS, draftCycle, type Aim } from "@/lib/training/cycle";
import { draftPlan } from "@/lib/training/draft";
import { createPlanAction } from "./actions";

const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const fullDay = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const label = "text-sm font-bold tracking-[2px] text-ink-soft";
const field =
  "min-h-11 border border-line bg-night px-3 text-[17px] text-ink [color-scheme:dark] focus:border-cyan focus:outline-none";

export function PlanForm({
  days,
  longDay,
  raceDate,
  aim,
  start,
  replaces = false,
  outdated = false,
}: {
  days: number[];
  longDay: number;
  /** Course principale à préparer ; null pour un plan de progression. */
  raceDate: string | null;
  /** But proposé pour un plan de progression. */
  aim: Aim;
  start: { min: string; max: string; suggested: string };
  /** Un plan existe déjà : demander confirmation avant de le remplacer. */
  replaces?: boolean;
  /** La course principale a changé : refaire le plan est utile même sans toucher au formulaire. */
  outdated?: boolean;
}) {
  const [state, action, pending] = useActionState(createPlanAction, {});
  const [picked, setPicked] = useState(days);
  const [long, setLong] = useState(longDay);
  const [from, setFrom] = useState(start.suggested);
  const [goal, setGoal] = useState<string>(aim);
  const draftFrom = (day: string, on: number[]) => (raceDate ? draftPlan(raceDate, day, on) : draftCycle(day, on));
  const draft = from >= start.min && from <= start.max ? draftFrom(from, picked) : null;
  // On compare la première séance, pas la date saisie : deux dates peuvent donner le même plan.
  const sameDays = picked.length === days.length && picked.every((d) => days.includes(d));
  const sameStart = draft !== null && draft.firstDay === draftFrom(start.suggested, days)?.firstDay;
  const unchanged = replaces && !outdated && sameDays && long === longDay && sameStart && (raceDate !== null || goal === aim);

  // Après l'hydratation, l'envoi passe par ici : React viderait sinon les champs.
  const form = useRef<HTMLFormElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const send = () => {
    const data = new FormData(form.current!);
    startTransition(() => action(data));
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (replaces) dialog.current?.showModal();
    else send();
  };
  const confirm = () => {
    dialog.current?.close();
    send();
  };

  return (
    // Sans `action` pour un remplacement : avant l'hydratation, il partirait sans confirmation.
    <form ref={form} action={replaces ? undefined : action} onSubmit={submit} className="flex flex-col gap-4">
      {!raceDate && (
        <Choice
          legend="MON BUT"
          name="aim"
          value={goal}
          onChange={setGoal}
          options={AIMS.map((a) => ({ value: a.key, label: a.label, hint: a.hint }))}
          columns="sm:grid-cols-3"
        />
      )}
      <fieldset>
        <legend className="mb-2 text-sm font-bold tracking-[2px] text-ink-soft">JOURS DE COURSE (2 À 5)</legend>
        <div className="flex flex-wrap gap-2">
          {DAYS.map((d, i) => (
            <label key={d} className="cursor-pointer">
              <input
                type="checkbox"
                name="days"
                value={i + 1}
                checked={picked.includes(i + 1)}
                onChange={(e) =>
                  setPicked((old) => (e.target.checked ? [...old, i + 1] : old.filter((x) => x !== i + 1)))
                }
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
          <label htmlFor="from" className={label}>
            COMMENCER LE
          </label>
          <input
            id="from"
            name="from"
            type="date"
            required
            min={start.min}
            max={start.max}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className={field}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="longDay" className={label}>
            JOUR DE LA SORTIE LONGUE
          </label>
          <select
            id="longDay"
            name="longDay"
            value={long}
            onChange={(e) => setLong(Number(e.target.value))}
            className={field}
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
          disabled={pending || unchanged}
          aria-describedby={unchanged ? "plan-inchange" : undefined}
          className={`min-h-11 cursor-pointer px-6 text-sm font-bold tracking-[2px] ${
            unchanged
              ? "border border-pink/70 bg-pink/25 text-pink-light disabled:cursor-not-allowed"
              : "bg-pink text-night shadow-[0_0_14px_var(--color-pink)] disabled:cursor-wait disabled:opacity-60"
          }`}
        >
          {pending ? "CRÉATION…" : replaces ? "REMPLACER LE PLAN" : "CRÉER LE PLAN"}
        </button>
      </div>
      {unchanged && (
        <p id="plan-inchange" className="text-sm text-ink-soft">
          Change {raceDate ? "" : "ton but, "}tes jours, la date de début ou la sortie longue pour pouvoir remplacer le plan.
        </p>
      )}
      {draft && (
        <p>
          Première séance : <strong>{fullDay.format(dayAsDate(draft.firstDay))}</strong>
          <span className="text-ink-soft"> · {draft.weeks} semaines{raceDate ? " jusqu’à la course" : ""}</span>
        </p>
      )}
      <p role="status" className={`text-sm empty:hidden ${state.ok === false ? "text-pink" : "text-green"}`}>
        {pending ? "" : state.message}
      </p>
      {replaces && (
        <dialog
          ref={dialog}
          aria-labelledby="refaire-titre"
          aria-describedby="refaire-texte"
          className="panel m-auto w-[min(460px,calc(100vw-40px))] bg-panel p-6 text-ink [--glow:var(--color-pink)] backdrop:bg-night/80"
        >
          <h2 id="refaire-titre" className="font-display text-base tracking-[3px] text-pink">
            REFAIRE // LE PLAN ?
          </h2>
          <div id="refaire-texte" className="mt-4 flex flex-col gap-3 leading-snug">
            <p>
              Ton plan actuel sera remplacé
              {draft && (
                <>
                  . Le nouveau commence le <strong>{fullDay.format(dayAsDate(draft.firstDay))}</strong>
                </>
              )}
              .
            </p>
            <p className="text-ink-soft">
              Les séances déjà passées cette semaine et tes courses Garmin sont gardées. Le reste du plan est
              recalculé, et tu ne pourras pas revenir en arrière.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className="min-h-11 cursor-pointer border border-line px-5 text-sm font-bold tracking-[2px] text-ink hover:border-cyan"
            >
              ANNULER
            </button>
            <button
              type="button"
              onClick={confirm}
              className="min-h-11 cursor-pointer bg-pink px-5 text-sm font-bold tracking-[2px] text-night"
            >
              REMPLACER
            </button>
          </div>
        </dialog>
      )}
    </form>
  );
}
