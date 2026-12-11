import type { Metadata } from "next";
import { Suspense } from "react";
import { Block, Ghost, Loading, times, Txt } from "@/components/skeleton";
import { SyncButton } from "@/components/sync-button";
import { OwnerOnly } from "@/components/owner-only";
import { getConfig } from "@/lib/config";
import { vapidPublicKey } from "@/lib/push";
import { GarminKeyForm, SettingsForm } from "./config-forms";
import { IntervalsForm } from "./intervals-form";
import { Notifications } from "./notifications";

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
      <Suspense fallback={<ConfigSkeleton />}>
        <Config />
      </Suspense>
    </main>
  );
}

async function Config() {
  const { garmin, intervals, report } = await getConfig();
  const connected = garmin.source !== null;
  const publicKey = vapidPublicKey();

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

      <section className="panel flex flex-col gap-3.5 p-6" style={{ ["--glow" as string]: "var(--color-orange)" }}>
        <h2 className="font-display text-base tracking-[3px] text-orange">MONTRE // INTERVALS.ICU</h2>
        <p className="leading-normal text-ink-soft">
          Tes séances des 14 prochains jours sont envoyées à Intervals.icu chaque nuit et dès que le plan change.
          Intervals.icu les transmet à Garmin Connect, puis à ta montre, 7 jours à l’avance. Tes zones cardiaques Garmin y
          sont recopiées. Pour l’instant, seules les séances à partir du 1er janvier 2027 sont envoyées.
        </p>
        <p className="leading-normal text-ink-soft">
          Clé : sur intervals.icu, Settings › Developer Settings › API Key. Elle est vérifiée puis stockée chiffrée ; elle
          n’est jamais réaffichée.
        </p>
        <p className="text-[15px]">
          {intervals.connected
            ? intervals.syncedAt
              ? `Dernier envoi : ${syncFmt.format(intervals.syncedAt).replace(/\//g, ".")} · ${intervals.status ?? ""}`
              : "Clé enregistrée, rien envoyé encore"
            : "Aucune clé enregistrée"}
        </p>
        <OwnerOnly>
          <IntervalsForm connected={intervals.connected} />
        </OwnerOnly>
      </section>

      <section className="panel flex flex-col gap-3.5 p-6" style={{ ["--glow" as string]: "var(--color-green)" }}>
        <h2 className="font-display text-base tracking-[3px] text-green">NOTIFICATIONS // DEMAIN</h2>
        <p className="leading-normal text-ink-soft">
          Chaque soir entre 21 h et 22 h, la séance prévue le lendemain, ou « repos ». À activer sur chaque appareil.
        </p>
        <OwnerOnly>
          {publicKey ? (
            <Notifications publicKey={publicKey} />
          ) : (
            <p className="text-ink-soft">Pas encore configurées sur le serveur : clés VAPID manquantes.</p>
          )}
        </OwnerOnly>
      </section>

      <SettingsForm report={report} />
    </>
  );
}

function ConfigSkeleton() {
  return (
    <Loading label="Chargement des réglages" className="flex flex-col gap-5">
      <section className="panel flex flex-col gap-3.5 p-6" style={{ ["--glow" as string]: "var(--color-cyan)" }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base tracking-[3px] text-cyan">GARMIN // LIAISON</h2>
          <Block className="h-[30px] w-[170px]" />
        </div>
        <p className="leading-normal">
          <Txt n={215} />
        </p>
        <p className="text-[15px]">
          <Txt n={58} />
        </p>
        <div className="flex flex-col gap-2">
          <p className="text-sm font-bold tracking-[2px]">
            <Txt n={28} />
          </p>
          <div className="flex flex-wrap gap-2.5">
            <Block className="h-11 flex-[1_1_260px]" />
            <Ghost className="px-4">TESTER</Ghost>
            <Ghost className="px-4">ENREGISTRER LA CLÉ</Ghost>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3.5">
          <span className="text-[15px]">
            <Txt n={52} />
          </span>
          <Ghost className="px-[18px] text-[15px]">SYNCHRONISER</Ghost>
        </div>
      </section>
      <section className="panel flex flex-col gap-3.5 p-6" style={{ ["--glow" as string]: "var(--color-orange)" }}>
        <h2 className="font-display text-base tracking-[3px] text-orange">MONTRE // INTERVALS.ICU</h2>
        <p className="leading-normal">
          <Txt n={250} />
        </p>
        <p className="leading-normal">
          <Txt n={120} />
        </p>
        <p className="text-[15px]">
          <Txt n={60} />
        </p>
        <div className="flex flex-wrap gap-2.5">
          <Block className="h-11 flex-[1_1_260px]" />
          <Ghost className="px-4">ENREGISTRER LA CLÉ</Ghost>
        </div>
      </section>
      <section className="panel flex flex-col gap-3.5 p-6" style={{ ["--glow" as string]: "var(--color-green)" }}>
        <h2 className="font-display text-base tracking-[3px] text-green">NOTIFICATIONS // DEMAIN</h2>
        <p className="leading-normal">
          <Txt n={100} />
        </p>
        <p className="text-[15px]">
          <Txt n={30} />
        </p>
        <div className="flex flex-wrap gap-2.5">
          <Ghost className="px-4">ENVOYER UN ESSAI</Ghost>
          <Ghost className="px-4">DÉSACTIVER</Ghost>
        </div>
      </section>
      <section className="panel flex flex-col gap-4 p-6" style={{ ["--glow" as string]: "var(--color-pink)" }}>
        <h2 className="font-display text-base tracking-[3px] text-pink">RAPPORT // PLANIFICATION</h2>
        <p className="text-sm">
          <Txt n={190} />
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Block className="h-[70px]" />
          <Block className="h-[70px]" />
        </div>
        <div className="flex flex-col gap-2 pt-7">
          {times(3, (i) => (
            <Block key={i} className="h-12" />
          ))}
        </div>
        <Block className="h-[70px]" />
      </section>
      <p className="border border-line bg-panel/90 p-6">
        <Txt n={76} />
      </p>
      <Ghost className="min-h-12 self-end px-7 text-base tracking-[3px]">ENREGISTRER</Ghost>
    </Loading>
  );
}
