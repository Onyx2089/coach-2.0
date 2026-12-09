import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Connexion" };

export default function LoginPage() {
  return (
    <main className="flex min-h-[80vh] items-center justify-center">
      <section className="panel w-full max-w-sm p-8">
        <div className="mb-2 font-display text-[26px] font-extrabold tracking-[3px] text-pink [text-shadow:0_0_12px_var(--color-pink)]">
          COACH 2.0
        </div>
        <h1 className="glitch mb-6 font-display text-2xl tracking-[2px] text-white">ACCESS_GATE</h1>
        <LoginForm />
      </section>
    </main>
  );
}
