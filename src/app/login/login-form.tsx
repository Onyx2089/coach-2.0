"use client";

import { useActionState } from "react";
import type { Role } from "@/lib/session";
import { login, type LoginState } from "./actions";

const MODES = {
  owner: {
    label: "Mot de passe",
    submit: "SE CONNECTER",
    button: "border-cyan text-cyan hover:bg-cyan/10",
  },
  guest: {
    label: "Mot de passe invité",
    submit: "ENTRER EN INVITÉ",
    button: "border-violet text-violet-light hover:bg-violet/10",
  },
} satisfies Record<Role, unknown>;

export function LoginForm({ mode }: { mode: Role }) {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(login, {});
  const { label, submit, button } = MODES[mode];
  const id = `password-${mode}`;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="mode" value={mode} />
      <label htmlFor={id} className="text-sm font-semibold tracking-[2px] text-ink-soft uppercase">
        {label}
      </label>
      <input
        id={id}
        name="password"
        type="password"
        // Le navigateur ne doit pas proposer le mot de passe du propriétaire dans le champ invité.
        autoComplete={mode === "owner" ? "current-password" : "off"}
        required
        autoFocus={mode === "owner"}
        aria-invalid={state.error ? true : undefined}
        aria-describedby={state.error ? `${id}-error` : undefined}
        className="min-h-11 border border-line bg-night px-3 font-mono text-lg text-ink focus:border-cyan"
      />
      {state.error && (
        <p id={`${id}-error`} role="alert" className="font-bold text-pink">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className={`min-h-11 cursor-pointer border bg-transparent text-[15px] font-bold tracking-[2px] transition-colors disabled:cursor-wait disabled:opacity-60 ${button}`}
      >
        {pending ? "CONNEXION…" : submit}
      </button>
    </form>
  );
}
