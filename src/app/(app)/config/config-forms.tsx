"use client";

import { useActionState, useState } from "react";
import { saveConfig, saveGarminKey, testGarmin, type FormState } from "./actions";
import type { ConfigData } from "@/lib/config";

const field =
  "min-h-11 min-w-0 border border-line bg-night px-3 text-[17px] text-ink [color-scheme:dark] focus:border-cyan focus:outline-none aria-[invalid=true]:border-pink";
const labelCls = "text-sm font-bold tracking-[2px] text-ink-soft";

function Status({ state, pending }: { state: FormState; pending: boolean }) {
  return (
    <span role="status" className={`text-sm ${state.ok === false ? "text-pink" : state.ok ? "text-green" : "text-ink-soft"}`}>
      {pending ? "…" : state.message}
    </span>
  );
}

export function GarminKeyForm() {
  const [testState, testAction, testing] = useActionState(testGarmin, {});
  const [saveState, saveAction, saving] = useActionState(saveGarminKey, {});
  const [last, setLast] = useState<"test" | "save" | null>(null);
  const state = last === "save" ? saveState : last === "test" ? testState : {};

  return (
    <form className="flex flex-col gap-2">
      <label htmlFor="garminKey" className={labelCls}>
        NOUVELLE CLÉ API PERSONNELLE
      </label>
      <div className="flex flex-wrap gap-2.5">
        <input
          id="garminKey"
          name="garminKey"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="Laisser vide pour garder la clé actuelle"
          className={`${field} flex-[1_1_260px]`}
        />
        <button
          formAction={testAction}
          onClick={() => setLast("test")}
          disabled={testing || saving}
          className="min-h-11 cursor-pointer border border-cyan bg-transparent px-4 text-sm font-bold tracking-[2px] text-cyan hover:bg-cyan/10 disabled:cursor-wait disabled:opacity-60"
        >
          {testing ? "TEST…" : "TESTER"}
        </button>
        <button
          formAction={saveAction}
          onClick={() => setLast("save")}
          disabled={testing || saving}
          className="min-h-11 cursor-pointer border border-cyan bg-cyan px-4 text-sm font-bold tracking-[2px] text-night hover:bg-cyan-light disabled:cursor-wait disabled:opacity-60"
        >
          {saving ? "VÉRIFICATION…" : "ENREGISTRER LA CLÉ"}
        </button>
      </div>
      <Status state={state} pending={testing || saving} />
    </form>
  );
}

function Switch({ name, label, defaultChecked }: { name: string; label: string; defaultChecked: boolean }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between border border-line bg-night px-3.5 text-[17px]">
      <span>{label}</span>
      <input type="checkbox" role="switch" name={name} defaultChecked={defaultChecked} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="flex h-[26px] w-[46px] items-center border border-line bg-grid p-1 transition-all peer-checked:justify-end peer-checked:border-cyan peer-checked:bg-cyan peer-checked:shadow-[0_0_10px_var(--color-cyan)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cyan"
      >
        <span className="size-[18px] bg-night" />
      </span>
    </label>
  );
}

function ErrMsg({ errors, k }: { errors?: Record<string, string>; k: string }) {
  return errors?.[k] ? (
    <span id={`${k}-err`} className="text-sm text-pink">
      {errors[k]}
    </span>
  ) : null;
}

const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const DISTANCES = [
  { m: 5000, label: "5 km" },
  { m: 10000, label: "10 km" },
  { m: 21097.5, label: "Semi-marathon" },
  { m: 42195, label: "Marathon" },
];

function formatTime(s: number | null) {
  if (!s) return "";
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function SettingsForm({ report, goal }: Pick<ConfigData, "report" | "goal">) {
  const [state, action, pending] = useActionState(saveConfig, {});
  const err = (k: string) => state.errors?.[k];
  // Après un envoi, on réaffiche ce qui a été saisi (sinon React remet le formulaire à zéro).
  const v = state.values;
  const val = (k: string, initial: string | number) => (v ? (v[k] ?? "") : String(initial));
  const on = (k: string, initial: boolean) => (v ? v[k] === "on" : initial);
  const errProps = (k: string) =>
    err(k) ? { "aria-invalid": true as const, "aria-describedby": `${k}-err` } : {};

  return (
    <form action={action} className="flex flex-col gap-5">
      <section className="panel flex flex-col gap-4 p-6" style={{ ["--glow" as string]: "var(--color-pink)" }}>
        <h2 className="font-display text-base tracking-[3px] text-pink">RAPPORT // PLANIFICATION</h2>
        <p className="text-sm text-ink-soft">
          Pour l’instant, c’est Claude Code qui rédige les rapports à la demande : ces réglages serviront quand la
          génération automatique sera branchée. Le style est déjà pris en compte.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="reportDay" className={labelCls}>
              JOUR D’ENVOI
            </label>
            <select id="reportDay" name="reportDay" defaultValue={val("reportDay", report.day)} className={field} {...errProps("reportDay")}>
              {DAYS.map((d, i) => (
                <option key={d} value={i + 1}>
                  {d}
                </option>
              ))}
            </select>
            <ErrMsg errors={state.errors} k="reportDay" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="reportHour" className={labelCls}>
              HEURE (PARIS)
            </label>
            <select id="reportHour" name="reportHour" defaultValue={val("reportHour", report.hour)} className={field} {...errProps("reportHour")}>
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, "0")}:00
                </option>
              ))}
            </select>
            <ErrMsg errors={state.errors} k="reportHour" />
          </div>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className={`${labelCls} mb-2`}>CANAUX</legend>
          <Switch name="channelEmail" label="E-mail" defaultChecked={on("channelEmail", report.email)} />
          <Switch name="channelNotification" label="Notification sur le téléphone" defaultChecked={on("channelNotification", report.notification)} />
          <Switch name="channelNotion" label="Page Notion" defaultChecked={on("channelNotion", report.notion)} />
        </fieldset>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="reportStyle" className={labelCls}>
            STYLE DU RAPPORT
          </label>
          <select id="reportStyle" name="reportStyle" defaultValue={val("reportStyle", report.style)} className={field} {...errProps("reportStyle")}>
            <option value="concis">Coach bienveillant et concis</option>
            <option value="detaille">Détaillé et technique</option>
            <option value="chiffres">Juste les chiffres</option>
          </select>
          <ErrMsg errors={state.errors} k="reportStyle" />
        </div>
      </section>

      <section className="flex flex-col gap-4 border border-line bg-panel/90 p-6">
        <h2 className="font-display text-base tracking-[3px] text-cyan">MISSION // OBJECTIF</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="race" className={labelCls}>
              COURSE
            </label>
            <input
              id="race"
              name="race"
              defaultValue={val("race", goal?.race ?? "")}
              placeholder="ex. Semi de Paris"
              className={field}
              {...errProps("race")}
            />
            <ErrMsg errors={state.errors} k="race" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="distance" className={labelCls}>
              DISTANCE
            </label>
            <select id="distance" name="distance" defaultValue={val("distance", goal?.distanceM ?? 21097.5)} className={field} {...errProps("distance")}>
              {DISTANCES.map((d) => (
                <option key={d.m} value={d.m}>
                  {d.label}
                </option>
              ))}
            </select>
            <ErrMsg errors={state.errors} k="distance" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="raceDate" className={labelCls}>
              DATE
            </label>
            <input
              id="raceDate"
              name="raceDate"
              type="date"
              defaultValue={val("raceDate", goal?.raceDate ?? "")}
              className={field}
              {...errProps("raceDate")}
            />
            <ErrMsg errors={state.errors} k="raceDate" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="targetTime" className={labelCls}>
              TEMPS VISÉ (FACULTATIF)
            </label>
            <input
              id="targetTime"
              name="targetTime"
              inputMode="numeric"
              defaultValue={val("targetTime", formatTime(goal?.targetTimeS ?? null))}
              placeholder="ex. 1:55:00"
              className={field}
              {...errProps("targetTime")}
            />
            <ErrMsg errors={state.errors} k="targetTime" />
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-4">
        <Status state={state} pending={pending} />
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 cursor-pointer bg-pink px-7 text-base font-bold tracking-[3px] text-night shadow-[0_0_16px_var(--color-pink)] disabled:cursor-wait disabled:opacity-60"
        >
          {pending ? "ENREGISTREMENT…" : "ENREGISTRER"}
        </button>
      </div>
    </form>
  );
}
