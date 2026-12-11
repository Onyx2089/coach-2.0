import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { FeelingSummary } from "@/components/feeling-summary";
import { OwnerOnly } from "@/components/owner-only";
import { formatDuration, formatKm } from "@/lib/format";
import { getFeelingPage, type FeelingRun } from "@/lib/feeling";
import { adviceFor } from "@/lib/training/feeling";
import { SESSION_LABELS, sessionDay } from "@/lib/training/labels";
import { FeelingForm } from "./feeling-form";

export const metadata: Metadata = { title: "Ressenti" };

const TONES = {
  alerte: { cls: "border-pink bg-pink/[0.07]", title: "text-pink", label: "REPOS // D’ABORD" },
  attention: { cls: "border-yellow bg-yellow/[0.07]", title: "text-yellow", label: "À SURVEILLER" },
  ok: { cls: "border-green bg-green/[0.07]", title: "text-green", label: "C’EST NOTÉ" },
};

export default function FeelingPage({ searchParams }: PageProps<"/ressenti">) {
  return (
    <main className="flex flex-col gap-6">
      <h1 className="glitch font-display text-[40px] tracking-[2px] text-white">RESSENTI</h1>
      <Suspense fallback={<div className="h-[600px] animate-pulse border border-line bg-panel/60" aria-busy="true" />}>
        <FeelingScreen searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function FeelingScreen({ searchParams }: { searchParams: PageProps<"/ressenti">["searchParams"] }) {
  const { seance } = await searchParams;
  const { selected, runs } = await getFeelingPage(typeof seance === "string" && /^\d{1,9}$/.test(seance) ? Number(seance) : null);

  return (
    <>
      {selected ? (
        <Selected run={selected} />
      ) : (
        <p className="text-ink-soft">
          {runs.length ? "Séance introuvable. Choisis-en une dans la liste." : "Aucune séance pour l’instant. Synchronise ta montre depuis le Dashboard."}
        </p>
      )}
      {runs.length > 0 && (
        <section className="panel-plain p-[22px]">
          <h2 className="mb-2 font-display text-base tracking-[3px] text-cyan">DERNIÈRES // SÉANCES</h2>
          <ul>
            {runs.map((r) => (
              <li key={r.id} className="border-t border-line first:border-t-0">
                <Link
                  href={`/ressenti?seance=${r.id}`}
                  aria-current={r.id === selected?.id ? "true" : undefined}
                  className={`flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 px-2 py-2.5 text-ink no-underline hover:bg-cyan/10 hover:text-ink ${
                    r.id === selected?.id ? "bg-cyan/10" : ""
                  }`}
                >
                  <span className="w-[92px] shrink-0 font-bold">{sessionDay(r.date)}</span>
                  <span className="w-[170px] shrink-0 text-ink-soft">
                    {SESSION_LABELS[r.type]} {formatKm(r.distanceM)}
                  </span>
                  {r.feeling ? <FeelingSummary feeling={r.feeling} /> : (
                    <OwnerOnly fallback={<span className="text-ink-soft">Pas noté</span>}>
                      <span className="text-cyan">Noter ›</span>
                    </OwnerOnly>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Selected({ run }: { run: FeelingRun }) {
  const advice = run.feeling && adviceFor(run.feeling, run.type);
  const tone = advice && TONES[advice.tone];
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <p className="text-xl font-bold">
          {sessionDay(run.date)} · {SESSION_LABELS[run.type]} {formatKm(run.distanceM)}
        </p>
        <p className="text-ink-soft">
          {formatDuration(run.durationS)}
          {run.avgHr ? ` · ${run.avgHr} bpm` : ""}
        </p>
        <Link href={`/seance/${run.id}`} className="inline-flex min-h-11 items-center">
          Voir la séance ›
        </Link>
      </div>
      {advice && tone && (
        <section role="status" className={`border-l-[3px] px-[18px] py-4 ${tone.cls}`}>
          <h2 className={`font-display text-sm tracking-[3px] ${tone.title}`}>{tone.label}</h2>
          <p className="mt-2 leading-snug">{advice.text}</p>
        </section>
      )}
      <OwnerOnly
        fallback={
          <section className="panel-plain p-[22px]">
            {run.feeling ? <FeelingSummary feeling={run.feeling} /> : <p className="text-ink-soft">Pas encore noté.</p>}
            {run.feeling?.note && <p className="mt-2 break-words whitespace-pre-line text-ink-soft">{run.feeling.note}</p>}
          </section>
        }
      >
        <FeelingForm key={run.id} runId={run.id} feeling={run.feeling} />
      </OwnerOnly>
    </>
  );
}
