"use client";

import { useActionState, useState } from "react";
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
  const [visible, setVisible] = useState(false);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="mode" value={mode} />
      <label htmlFor={id} className="text-sm font-semibold tracking-[2px] text-ink-soft uppercase">
        {label}
      </label>
      <div className="flex">
        <input
          id={id}
          name="password"
          type={visible ? "text" : "password"}
          // Le navigateur ne doit pas proposer le mot de passe du propriétaire dans le champ invité.
          autoComplete={mode === "owner" ? "current-password" : "off"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          autoFocus={mode === "owner"}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? `${id}-error` : undefined}
          className="min-h-11 min-w-0 flex-1 border border-line bg-night px-3 font-mono text-lg text-ink focus:border-cyan"
        />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-pressed={visible}
          aria-controls={id}
          aria-label={`Afficher le ${label.toLowerCase()}`}
          className={`flex size-11 shrink-0 cursor-pointer items-center justify-center border border-l-0 border-line hover:text-cyan ${
            visible ? "text-cyan" : "text-ink-soft"
          }`}
        >
          <EyeIcon crossed={visible} />
        </button>
      </div>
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

/** Œil, barré quand le mot de passe est affiché. */
function EyeIcon({ crossed }: { crossed: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-2">
      <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {crossed && <path d="M4 20 20 4" />}
    </svg>
  );
}
