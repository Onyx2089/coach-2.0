"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatPace } from "@/lib/format";
import { SESSION_LABELS, sessionDay } from "@/lib/training/labels";
import type { Race, RacePreview } from "@/lib/races";
import type { DatedSession } from "@/lib/training/races";
import { raceAction, type RaceFormState } from "./actions";

const field =
  "min-h-11 min-w-0 border border-line bg-night px-3 text-[17px] text-ink [color-scheme:dark] focus:border-cyan focus:outline-none aria-[invalid=true]:border-pink";
const labelCls = "text-sm font-bold tracking-[2px] text-ink-soft";
const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

const toValues = (r: Race | null) => ({
  name: r?.name ?? "",
  date: r?.date ?? "",
  distance: r ? nf.format(r.distanceM / 1000) : "",
  priority: r ? (r.main ? "principale" : "secondaire") : "",
  goal: r?.targetTimeS ? "temps" : "finir",
  h: r?.targetTimeS ? String(Math.floor(r.targetTimeS / 3600)) : "",
  m: r?.targetTimeS ? String(Math.floor((r.targetTimeS % 3600) / 60)) : "",
  s: r?.targetTimeS ? String(r.targetTimeS % 60) : "",
});
type Values = ReturnType<typeof toValues>;

export function RaceForm({ race, today }: { race: Race | null; today: string }) {
  const router = useRouter();
  const [v, setV] = useState<Values>(() => toValues(race));
  // L'aperçu ne vaut que pour ce qui a été envoyé : toute modification le masque.
  const [stale, setStale] = useState(false);
  const [state, run, pending] = useActionState(async (prev: RaceFormState, data: FormData) => {
    const next = await raceAction(prev, data);
    if (next.ok) {
      if (race) router.replace("/courses", { scroll: false });
      else setV(toValues(null));
    }
    return next;
  }, {});

  const set = (k: keyof Values, value: string) => {
    setV((old) => ({ ...old, [k]: value }));
    setStale(true);
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    setStale(false);
    startTransition(() => run(data));
  };

  const shown: RaceFormState = stale ? {} : state;
  const err = (k: string) => shown.errors?.[k];
  const errProps = (k: string) => (err(k) ? { "aria-invalid": true as const, "aria-describedby": `${k}-err` } : {});
  const errMsg = (k: string) =>
    err(k) ? (
      <span id={`${k}-err`} className="text-sm text-pink">
        {err(k)}
      </span>
    ) : null;

  const kmValue = Number(v.distance.replace(",", "."));
  const seconds = Number(v.h || 0) * 3600 + Number(v.m || 0) * 60 + Number(v.s || 0);

  return (
    <form
      // Sert tant que la page n'est pas prête : React met alors l'envoi en attente. Ensuite,
      // `onSubmit` prend le relais, pour que React ne vide pas les champs après l'aperçu.
      action={run}
      onSubmit={submit}
      noValidate
      className="panel flex flex-col gap-5 p-6"
      style={{ ["--glow" as string]: "var(--color-cyan)" }}
    >
      <h2 className="font-display text-base tracking-[3px] text-cyan">{race ? "MODIFIER // LA COURSE" : "AJOUTER // UNE COURSE"}</h2>
      <input type="hidden" name="id" value={race?.id ?? ""} />

      <div className="flex flex-col gap-1.5">
        <label htmlFor="name" className={labelCls}>
          NOM
        </label>
        <input
          id="name"
          name="name"
          maxLength={80}
          autoComplete="off"
          placeholder="10 km de Paris"
          value={v.name}
          onChange={(e) => set("name", e.target.value)}
          className={field}
          {...errProps("name")}
        />
        {errMsg("name")}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="date" className={labelCls}>
            DATE
          </label>
          <input
            id="date"
            name="date"
            type="date"
            min={today}
            value={v.date}
            onChange={(e) => set("date", e.target.value)}
            className={field}
            {...errProps("date")}
          />
          {errMsg("date")}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="distance" className={labelCls}>
            DISTANCE (KM)
          </label>
          <input
            id="distance"
            name="distance"
            inputMode="decimal"
            autoComplete="off"
            placeholder="10"
            value={v.distance}
            onChange={(e) => set("distance", e.target.value)}
            className={field}
            {...errProps("distance")}
          />
          {errMsg("distance")}
        </div>
      </div>

      <Choice
        legend="IMPORTANCE"
        name="priority"
        value={v.priority}
        onChange={(x) => set("priority", x)}
        options={[
          { value: "principale", label: "Principale", hint: "Tout le plan est construit pour elle." },
          { value: "secondaire", label: "Secondaire", hint: "Elle prend la place d’une séance du plan." },
        ]}
        error={errMsg("priority")}
      />
      <Choice
        legend="MON BUT"
        name="goal"
        value={v.goal}
        onChange={(x) => set("goal", x)}
        options={[
          { value: "finir", label: "La finir", hint: "Pas de chrono." },
          { value: "temps", label: "Faire un temps", hint: "Tu vises un chrono précis." },
        ]}
      />
      {v.goal === "temps" && (
        <fieldset className="flex flex-col gap-1.5">
          <legend className={`${labelCls} mb-1.5`}>TEMPS VISÉ</legend>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["h", "Heures", "h"],
                ["m", "Minutes", "min"],
                ["s", "Secondes", "s"],
              ] as const
            ).map(([k, label, unit]) => (
              <span key={k} className="flex items-center gap-1.5">
                <input
                  name={k}
                  aria-label={label}
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={2}
                  placeholder="0"
                  value={v[k]}
                  onChange={(e) => set(k, e.target.value.replace(/\D/g, ""))}
                  className={`${field} w-16 text-center`}
                  {...errProps("time")}
                />
                {unit}
              </span>
            ))}
            {kmValue > 0 && seconds > 0 && (
              <span className="font-bold text-cyan">soit {formatPace(seconds / kmValue)} /km</span>
            )}
          </div>
          {errMsg("time")}
        </fieldset>
      )}

      {shown.preview && <Preview preview={shown.preview} />}

      <div className="flex flex-wrap items-center gap-3">
        {shown.preview ? (
          <button
            type="submit"
            name="intent"
            value="save"
            disabled={pending}
            className="min-h-11 cursor-pointer bg-pink px-6 text-sm font-bold tracking-[2px] text-night shadow-[0_0_14px_var(--color-pink)] disabled:cursor-wait disabled:opacity-60"
          >
            {pending ? "ENREGISTREMENT…" : "ENREGISTRER LA COURSE"}
          </button>
        ) : (
          <button
            type="submit"
            name="intent"
            value="preview"
            disabled={pending}
            className="min-h-11 cursor-pointer bg-cyan px-6 text-sm font-bold tracking-[2px] text-night hover:bg-cyan-light disabled:cursor-wait disabled:opacity-60"
          >
            {pending ? "CALCUL…" : "VOIR L’EFFET SUR LE PLAN"}
          </button>
        )}
        {race && (
          <Link
            href="/courses"
            scroll={false}
            className="flex min-h-11 items-center border border-line px-5 text-sm font-bold tracking-[2px] text-ink-soft no-underline hover:border-cyan hover:text-ink"
          >
            ANNULER
          </Link>
        )}
        <p role="status" className={`text-sm empty:hidden ${shown.ok === false ? "text-pink" : "text-green"}`}>
          {pending ? "" : shown.message}
        </p>
      </div>
    </form>
  );
}

function Choice({
  legend,
  name,
  value,
  onChange,
  options,
  error,
}: {
  legend: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; hint: string }[];
  error?: React.ReactNode;
}) {
  return (
    <fieldset>
      <legend className={`${labelCls} mb-2`}>{legend}</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o.value} className="cursor-pointer">
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="peer sr-only"
            />
            <span className="block h-full border border-line px-3.5 py-2.5 peer-checked:border-cyan peer-checked:bg-cyan/15 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cyan hover:border-cyan">
              <span className="block text-[17px] font-bold">{o.label}</span>
              <span className="block text-[15px] text-ink-soft">{o.hint}</span>
            </span>
          </label>
        ))}
      </div>
      {error}
    </fieldset>
  );
}

const describe = (s: DatedSession | null) =>
  s ? `${s.race ? s.race.name : SESSION_LABELS[s.type]} ${nf.format(s.distanceM / 1000)} km` : "Repos";

function Preview({ preview }: { preview: RacePreview }) {
  return (
    <section aria-label="Effet sur le plan" className="flex flex-col gap-3 border border-line bg-night/60 p-4">
      <h3 className="text-sm font-bold tracking-[2px] text-ink-soft">EFFET SUR LE PLAN</h3>
      {preview.warnings.map((w) => (
        <p key={w} className="border-l-[3px] border-yellow bg-yellow/[0.07] px-3 py-2">
          {w}
        </p>
      ))}
      {preview.notes.map((n) => (
        <p key={n}>{n}</p>
      ))}
      {preview.changes &&
        (preview.changes.length === 0 ? (
          <p>Aucune séance ne change.</p>
        ) : (
          <ul className="flex flex-col">
            {preview.changes.map((c) => (
              <li key={c.date} className="flex flex-wrap items-baseline gap-x-3 border-t border-line py-2 first:border-t-0">
                <span className="w-[92px] shrink-0 font-bold">{sessionDay(c.date)}</span>
                <span className="text-ink-soft">
                  <span className="sr-only">Avant : </span>
                  {describe(c.before)}
                </span>
                <span aria-hidden="true" className="text-cyan">
                  →
                </span>
                <span className={`font-bold ${c.after?.race ? "text-violet-light" : ""}`}>
                  <span className="sr-only">Après : </span>
                  {describe(c.after)}
                </span>
              </li>
            ))}
          </ul>
        ))}
    </section>
  );
}
