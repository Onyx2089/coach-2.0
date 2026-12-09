import type { Metadata } from "next";
import { Suspense } from "react";
import { SyncButton } from "@/components/sync-button";
import { getConfig } from "@/lib/config";
import { GarminKeyForm, SettingsForm } from "./config-forms";

export const metadata: Metadata = { title: "Config" };

const syncFmt = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});

export default function ConfigPage() {
  return (
    <main className="flex max-w-[780px] flex-col gap-5">
      <h1 className="glitch font-display text-[40px] tracking-[2px] text-white">CONFIG</h1>
      <Suspense fallback={<div className="h-[900px] animate-pulse border border-line bg-panel/60" aria-busy="true" />}>
        <Config />
      </Suspense>
    </main>
  );
}

async function Config() {
  const { garmin, report, goal } = await getConfig();
  const connected = garmin.source !== null;

  return (
    <>
      <section className="panel flex flex-col gap-3.5 p-6" style={{ ["--glow" as string]: "var(--color-cyan)" }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base tracking-[3px] text-cyan">GARMIN // LIAISON</h2>
          <span
            className={`inline-flex items-center gap-2 border px-3 py-1 text-sm font-bold tracking-[2px] ${
              connected ? "border-green text-green" : "border-pink text-pink"
            }`}
          >
            <span
              aria-hidden="true"
              className={`size-2 rounded-full ${connected ? "bg-green shadow-[0_0_8px_var(--color-green)]" : "bg-pink"}`}
            />
            {connected ? "CLÉ CONFIGURÉE" : "NON CONFIGURÉ"}
          </span>
        </div>
        <p className="leading-normal text-ink-soft">
          Crée ta clé dans Garmin Connect (version web) : Paramètres › Personal API Key. Elle est vérifiée auprès de
          Garmin puis stockée chiffrée côté serveur ; elle n’est jamais réaffichée.
        </p>
        <p className="text-[15px]">
          Clé utilisée :{" "}
          {garmin.source === "base"
            ? "enregistrée depuis cet écran (chiffrée en base)"
            : garmin.source === "env"
              ? "variable d’environnement GARMIN_API_KEY"
              : "aucune"}
        </p>
        {garmin.undecryptable && (
          <p role="alert" className="border-l-[3px] border-pink bg-pink/10 px-3 py-2 text-sm">
            Une clé est enregistrée en base mais ne peut pas être déchiffrée ici : la variable ENCRYPTION_KEY de cet
            environnement est différente de celle utilisée pour l’enregistrer. Enregistre la clé à nouveau depuis cet
            environnement.
          </p>
        )}
        <GarminKeyForm />
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3.5">
          <span className="text-[15px] text-ink-soft">
            {garmin.lastSyncAt ? `Dernière synchro : ${syncFmt.format(garmin.lastSyncAt).replace(/\//g, ".")}` : "Jamais synchronisé"}{" "}
            · {garmin.activityCount} course{garmin.activityCount > 1 ? "s" : ""} en base
          </span>
          {connected && <SyncButton />}
        </div>
      </section>

      <SettingsForm report={report} goal={goal} />
    </>
  );
}
