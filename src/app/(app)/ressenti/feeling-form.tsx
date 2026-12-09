"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { Choice } from "@/components/choice";
import { AREAS, EFFORTS, PAINS, type Feeling } from "@/lib/training/feeling";
import { feelingAction, type FeelingFormState } from "./actions";

const options = (list: readonly { value: number; label: string; hint: string }[]) =>
  list.map((o) => ({ ...o, value: String(o.value) }));

export function FeelingForm({ runId, feeling }: { runId: number; feeling: Feeling | null }) {
  const [effort, setEffort] = useState(feeling ? String(feeling.effort) : "");
  const [pain, setPain] = useState(feeling ? String(feeling.pain) : "");
  const [area, setArea] = useState(feeling?.painArea ?? "");
  const [note, setNote] = useState(feeling?.note ?? "");
  const [state, run, pending] = useActionState<FeelingFormState, FormData>(feelingAction, {});

  // Après l'hydratation, l'envoi passe par ici : React viderait sinon les champs en cas d'erreur.
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => run(data));
  };
  const err = (k: string) =>
    state.errors?.[k] ? <p className="mt-1.5 text-sm text-pink">{state.errors[k]}</p> : null;

  return (
    <form action={run} onSubmit={submit} className="panel flex flex-col gap-5 p-6">
      <input type="hidden" name="id" value={runId} />
      <Choice
        legend="EFFORT"
        name="effort"
        value={effort}
        onChange={setEffort}
        options={options(EFFORTS)}
        columns="sm:grid-cols-2 lg:grid-cols-5"
        error={err("effort")}
      />
      <Choice
        legend="DOULEUR"
        name="pain"
        value={pain}
        onChange={setPain}
        options={options(PAINS)}
        columns="sm:grid-cols-3"
        error={err("pain")}
      />
      {Number(pain) > 0 && (
        <Choice
          legend="OÙ ?"
          name="painArea"
          value={area}
          onChange={setArea}
          options={AREAS.map((a) => ({ value: a, label: a }))}
          columns="grid-cols-3 sm:grid-cols-5 lg:grid-cols-9"
          error={err("painArea")}
        />
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="note" className="text-sm font-bold tracking-[2px] text-ink-soft">
          COMMENTAIRE (FACULTATIF)
        </label>
        <textarea
          id="note"
          name="note"
          rows={3}
          maxLength={500}
          placeholder="Sommeil, météo, chaussures…"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="border border-line bg-night px-3 py-2 text-[17px] text-ink focus:border-cyan focus:outline-none"
        />
        {err("note")}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 cursor-pointer bg-cyan px-6 text-sm font-bold tracking-[2px] text-night hover:bg-cyan-light disabled:cursor-wait disabled:opacity-60"
        >
          {pending ? "ENREGISTREMENT…" : feeling ? "MODIFIER" : "ENREGISTRER"}
        </button>
        <p role="status" className="text-sm text-pink empty:hidden">
          {pending ? "" : state.message}
        </p>
      </div>
    </form>
  );
}
