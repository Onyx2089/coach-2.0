"use client";

import { useActionState, useState } from "react";
import type { FormState } from "./actions";
import { removeIntervalsKey, saveIntervalsKey, sendToIntervals } from "./intervals-actions";

const field =
  "min-h-11 min-w-0 border border-line bg-night px-3 text-[17px] text-ink [color-scheme:dark] focus:border-cyan focus:outline-none";
const ghost =
  "min-h-11 cursor-pointer border border-cyan bg-transparent px-4 text-sm font-bold tracking-[2px] text-cyan hover:bg-cyan/10 disabled:cursor-wait disabled:opacity-60";
const solid =
  "min-h-11 cursor-pointer border border-cyan bg-cyan px-4 text-sm font-bold tracking-[2px] text-night hover:bg-cyan-light disabled:cursor-wait disabled:opacity-60";

export function IntervalsForm({ connected }: { connected: boolean }) {
  const [saveState, saveAction, saving] = useActionState(saveIntervalsKey, {});
  const [sendState, sendAction, sending] = useActionState(sendToIntervals, {});
  const [removeState, removeAction, removing] = useActionState(removeIntervalsKey, {});
  const [last, setLast] = useState<"save" | "send" | "remove" | null>(null);
  const state: FormState = last === "save" ? saveState : last === "send" ? sendState : last === "remove" ? removeState : {};
  const busy = saving || sending || removing;

  return (
    <form className="flex flex-col gap-2">
      <label htmlFor="intervalsKey" className="text-sm font-bold tracking-[2px] text-ink-soft">
        {connected ? "REMPLACER LA CLÉ" : "CLÉ API INTERVALS.ICU"}
      </label>
      <div className="flex flex-wrap gap-2.5">
        <input
          id="intervalsKey"
          name="intervalsKey"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder={connected ? "Laisser vide pour garder la clé actuelle" : "Colle ta clé ici"}
          className={`${field} flex-[1_1_260px]`}
        />
        <button formAction={saveAction} onClick={() => setLast("save")} disabled={busy} className={solid}>
          {saving ? "VÉRIFICATION…" : "ENREGISTRER LA CLÉ"}
        </button>
      </div>
      {connected && (
        <div className="flex flex-wrap gap-2.5">
          <button formAction={sendAction} onClick={() => setLast("send")} disabled={busy} className={ghost}>
            {sending ? "ENVOI…" : "ENVOYER MAINTENANT"}
          </button>
          <button formAction={removeAction} onClick={() => setLast("remove")} disabled={busy} className={ghost}>
            RETIRER LA CLÉ
          </button>
        </div>
      )}
      <span role="status" className={`text-sm ${state.ok === false ? "text-pink" : state.ok ? "text-green" : "text-ink-soft"}`}>
        {busy ? "…" : state.message}
      </span>
    </form>
  );
}
