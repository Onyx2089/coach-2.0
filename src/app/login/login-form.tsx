"use client";

import { useActionState } from "react";
import { login, type LoginState } from "./actions";

export function LoginForm() {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(login, {});

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <label htmlFor="password" className="text-sm font-semibold tracking-[2px] text-ink-soft uppercase">
        Mot de passe
      </label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        autoFocus
        aria-invalid={state.error ? true : undefined}
        aria-describedby={state.error ? "login-error" : undefined}
        className="min-h-11 border border-line bg-night px-3 font-mono text-lg text-ink focus:border-cyan"
      />
      {state.error && (
        <p id="login-error" role="alert" className="font-bold text-pink">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 cursor-pointer border border-cyan bg-transparent text-[15px] font-bold tracking-[2px] text-cyan transition-colors hover:bg-cyan/10 disabled:cursor-wait disabled:opacity-60"
      >
        {pending ? "CONNEXION…" : "SE CONNECTER"}
      </button>
    </form>
  );
}
