import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FeelingSummary } from "@/components/feeling-summary";
import { NeonMap } from "@/components/neon-map";
import { RunCharts } from "@/components/run-charts";
import { OwnerOnly } from "@/components/owner-only";
import { HrZones, RunTypeForm } from "@/components/run-details";
import { RefreshButton } from "@/components/refresh-button";
import { Block, Loading, times, Txt } from "@/components/skeleton";
import { getAnalysis } from "@/lib/analysis";
import { getFeeling } from "@/lib/feeling";
import { formatDuration, formatKm, formatPace } from "@/lib/format";
import { RUN_TYPES } from "@/lib/history";
import { getRunPage, type RunPage } from "@/lib/run";
import type { Tone } from "@/lib/training/analysis";
import type { Feeling } from "@/lib/training/feeling";

export const metadata: Metadata = { title: "Séance" };

const badgeFmt = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});

export default function SessionPage({ params }: PageProps<"/seance/[id]">) {
  return (
    <main className="flex flex-col gap-6">
      <Suspense fallback={<SessionSkeleton />}>
        <Session params={params} />
      </Suspense>
    </main>
  );
}

async function Session({ params }: { params: PageProps<"/seance/[id]">["params"] }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [run, feeling] = await Promise.all([getRunPage(Number(id)), getFeeling(Number(id))]);
  if (!run) notFound();
  const t = RUN_TYPES.find((x) => x.key === run.type)!;

  const kpis = [
    { label: "Distance", value: formatKm(run.distanceM).toUpperCase() },
    { label: "Durée", value: formatDuration(run.durationS).toUpperCase() },
    { label: "Allure", value: run.avgPaceSPerKm ? formatPace(run.avgPaceSPerKm) : "—" },
    { label: "FC moy. / max", value: run.avgHr ? `${run.avgHr}${run.maxHr ? ` / ${run.maxHr}` : ""}` : "—" },
    { label: "Dénivelé", value: run.elevationGainM !== null ? `+${Math.round(run.elevationGainM)} M` : "—" },
    { label: "Cadence", value: run.avgCadence ? `${run.avgCadence} PPM` : "—" },
  ];

  return (
    <>
      <div>
        <Link href={`/historique?seance=${run.id}`} className="inline-flex min-h-11 items-center text-sm font-bold tracking-[2px] no-underline">
          ‹ RETOUR AUX ARCHIVES
        </Link>
        <div className="mt-1 flex flex-wrap items-baseline gap-3">
          <h1 className="glitch font-display text-[36px] tracking-[2px] text-white uppercase">{t.label}</h1>
          <span className="border px-2.5 py-0.5 text-sm font-bold tracking-[1px] uppercase" style={{ borderColor: t.color, color: t.color }}>
            {badgeFmt.format(run.startedAt).replace(/\//g, ".").replace(" ", " · ")}
          </span>
          {run.name && <span className="text-[15px] text-ink-soft">{run.name}</span>}
        </div>
      </div>

      <dl className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
        {kpis.map((k) => (
          <div key={k.label} className="border border-line bg-panel/80 p-3.5">
            <dt className="text-[13px] tracking-[2px] text-ink-soft uppercase">{k.label}</dt>
            <dd className="mt-1 font-display text-[22px] font-extrabold">{k.value}</dd>
          </div>
        ))}
      </dl>

      <FeelingPanel runId={run.id} feeling={feeling} />

      <Suspense fallback={<AnalysisSkeleton />}>
        <AnalysisPanel runId={run.id} />
      </Suspense>

      <div className="flex flex-wrap gap-5">
        <section className="min-w-0 flex-[1_1_420px] border border-cyan bg-[#070618] p-[18px] shadow-[0_0_18px_color-mix(in_srgb,var(--color-cyan)_27%,transparent)]">
          <h2 className="mb-2.5 font-display text-[15px] tracking-[3px] text-cyan">TRACÉ GPS</h2>
          {run.track ? (
            <NeonMap coords={run.coords} fallback={<Track track={run.track} />} />
          ) : (
            <p className="text-ink-soft">Pas de tracé GPS (tapis ?).</p>
          )}
        </section>

        <section className="panel min-w-0 flex-[1_1_420px] p-[18px]" style={{ ["--glow" as string]: "var(--color-pink)" }}>
          <h2 className="mb-2.5 font-display text-[15px] tracking-[3px] text-pink">ALLURE &amp; FC</h2>
          {run.charts ? <RunCharts {...run.charts} /> : <p className="text-ink-soft">Pas de courbes pour cette séance.</p>}
        </section>
      </div>

      <div className="flex flex-wrap gap-5">
        <section className="panel-plain min-w-0 flex-[1_1_300px] p-[18px]">
          <h2 className="mb-3 font-display text-[15px] tracking-[3px] text-cyan">ZONES // FC</h2>
          <HrZones zones={run.hrZones} />
        </section>
        <OwnerOnly>
          <section className="panel-plain min-w-0 flex-[1_1_300px] p-[18px]">
            <RunTypeForm id={run.id} type={run.type} />
          </section>
        </OwnerOnly>
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <Splits splits={run.splits} />
        <section className="flex min-w-0 flex-[1_1_300px] flex-col gap-2.5 border-l-[3px] border-pink bg-pink/[0.07] p-[18px]">
          <h2 className="font-display text-[15px] tracking-[3px] text-pink">CLAUDE // ANALYSE</h2>
          {run.claudeNote ? (
            run.claudeNote.split(/\n\s*\n/).map((p, i) => (
              <p key={i} className="leading-normal">
                {p}
              </p>
            ))
          ) : (
            <p className="leading-normal text-ink-soft">
              Pas encore d’analyse pour cette séance. Elle est écrite avec le rapport de la semaine.
            </p>
          )}
        </section>
      </div>
    </>
  );
}

const TONE: Record<Tone, string> = {
  ok: "var(--color-green)",
  attention: "var(--color-yellow)",
  alerte: "var(--color-pink)",
  info: "var(--color-cyan)",
};
const timeFmt = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Paris" });

/** Analyse par des règles fixes (src/lib/training/analysis.ts), sans IA. */
async function AnalysisPanel({ runId }: { runId: number }) {
  const result = await getAnalysis(runId);
  if (!result) return null;
  const { analysis: a, at } = result;
  return (
    <section className="panel-plain p-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
        <h2 className="font-display text-[15px] tracking-[3px] text-cyan">ANALYSE // AUTO</h2>
        <RefreshButton label="RÉGÉNÉRER" pendingLabel="CALCUL…" />
      </div>
      <p className="mt-2 text-xl font-bold" style={{ color: TONE[a.tone] }}>
        {a.title}
      </p>
      <p className="mt-1 text-lg leading-snug">{a.advice}</p>
      {a.points.length > 0 && (
        <dl className="mt-4 grid gap-x-6 gap-y-3 md:grid-cols-2">
          {a.points.map((p) => (
            <div key={p.label} className="border-l-[3px] pl-3" style={{ borderColor: TONE[p.tone] }}>
              <dt className="text-[13px] font-semibold tracking-[2px] text-ink-soft uppercase">{p.label}</dt>
              <dd className="leading-snug">{p.text}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="mt-4 text-xs text-ink-soft">
        Calculée à <span role="status">{timeFmt.format(at)}</span> par des règles fixes, sans IA, avec ton plan, tes zones et
        ton ressenti du moment.
      </p>
    </section>
  );
}

function AnalysisSkeleton() {
  return (
    <section className="panel-plain p-[18px]" aria-busy="true">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
        <h2 className="font-display text-[15px] tracking-[3px] text-cyan">ANALYSE // AUTO</h2>
        <Block className="h-11 w-[130px]" />
      </div>
      <p className="mt-2 text-xl font-bold">
        <Txt n={16} />
      </p>
      <p className="mt-1 text-lg leading-snug">
        <Txt n={80} />
      </p>
      <div className="mt-4 grid gap-x-6 gap-y-3 md:grid-cols-2">
        {times(4, (i) => (
          <div key={i} className="border-l-[3px] border-line pl-3">
            <p className="text-[13px] tracking-[2px]">
              <Txt n={10} />
            </p>
            <p className="leading-snug">
              <Txt n={120} />
            </p>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs">
        <Txt n={110} />
      </p>
    </section>
  );
}

function FeelingPanel({ runId, feeling }: { runId: number; feeling: Feeling | null }) {
  return (
    <section className="panel-plain flex flex-wrap items-center gap-x-5 gap-y-2 px-[18px] py-3">
      <h2 className="font-display text-[15px] tracking-[3px] text-cyan">RESSENTI</h2>
      <div className="min-w-0 flex-1 max-sm:order-last max-sm:basis-full">
        {feeling ? (
          <>
            <FeelingSummary feeling={feeling} />
            {feeling.note && <p className="mt-1 break-words whitespace-pre-line text-ink-soft">{feeling.note}</p>}
          </>
        ) : (
          <p className="text-ink-soft">Pas encore noté.</p>
        )}
      </div>
      <OwnerOnly>
        <Link href={`/ressenti?seance=${runId}`} className="inline-flex max-sm:ml-auto min-h-11 items-center font-bold">
          {feeling ? "Modifier ›" : "Noter mon ressenti ›"}
        </Link>
      </OwnerOnly>
    </section>
  );
}

function Track({ track }: { track: NonNullable<RunPage["track"]> }) {
  const W = 480;
  const H = 300;
  const M = 24;
  // Points normalisés : le plus grand côté vaut 1. Mise à l'échelle en gardant les proportions, centrée.
  const wN = track.aspect >= 1 ? 1 : track.aspect;
  const hN = track.aspect >= 1 ? 1 / track.aspect : 1;
  const unit = Math.min((W - 2 * M) / wN, (H - 2 * M) / hN);
  const ox = (W - wN * unit) / 2;
  const oy = (H - hN * unit) / 2;
  const pts = track.points.map(([x, y]) => [ox + x * unit, oy + y * unit] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [sx, sy] = pts[0];
  const [ex, ey] = pts[pts.length - 1];
  const loop = Math.hypot(ex - sx, ey - sy) < 12;

  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Tracé GPS de la sortie">
        <path d={d} fill="none" stroke="var(--color-cyan)" strokeWidth={6} strokeLinejoin="round" strokeLinecap="round" opacity={0.25} />
        <path d={d} fill="none" stroke="var(--color-cyan)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={ex} cy={ey} r={7} fill="var(--color-pink)" stroke="#070618" strokeWidth={2} />
        <circle cx={sx} cy={sy} r={loop ? 4 : 7} fill="var(--color-green)" stroke="#070618" strokeWidth={2} />
      </svg>
      <ul className="mt-1.5 flex gap-4 text-sm text-ink-soft">
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-green" /> Départ
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-pink" /> Arrivée
        </li>
        <li>Nord en haut · sans fond de carte</li>
      </ul>
    </>
  );
}

function Splits({ splits }: { splits: RunPage["splits"] }) {
  if (splits.length === 0) {
    return (
      <section className="min-w-0 flex-[2_1_460px] border border-line bg-panel/80 p-[18px]">
        <h2 className="font-display text-[15px] tracking-[3px] text-cyan">SPLITS // KM PAR KM</h2>
        <p className="mt-2 text-ink-soft">Pas de splits pour cette séance.</p>
      </section>
    );
  }
  const full = splits.filter((s) => s.distanceM >= 900);
  const ref = full.length ? full : splits;
  const slow = Math.max(...ref.map((s) => s.paceSPerKm));
  const fast = Math.min(...ref.map((s) => s.paceSPerKm));
  const fastest = full.length ? full.reduce((a, b) => (b.paceSPerKm < a.paceSPerKm ? b : a)).km : null;

  return (
    <section className="min-w-0 flex-[2_1_460px] border border-line bg-panel/80 p-[18px]">
      <h2 className="mb-2.5 font-display text-[15px] tracking-[3px] text-cyan">SPLITS // KM PAR KM</h2>
      <table className="w-full border-separate border-spacing-y-1 text-[15px]">
        <thead>
          <tr className="text-left text-[12px] tracking-[2px] text-ink-soft">
            <th scope="col" className="w-14 font-normal">KM</th>
            <th scope="col" className="font-normal">
              <span className="sr-only">Barre d’allure</span>
            </th>
            <th scope="col" className="w-14 text-right font-normal">ALLURE</th>
            <th scope="col" className="w-14 text-right font-normal">FC</th>
            <th scope="col" className="w-16 text-right font-normal">D+ / D−</th>
          </tr>
        </thead>
        <tbody>
          {splits.map((s) => {
            const pct = slow === fast ? 70 : 30 + ((slow - Math.min(Math.max(s.paceSPerKm, fast), slow)) / (slow - fast)) * 70;
            const partial = s.distanceM < 900;
            return (
              <tr key={s.km}>
                <th scope="row" className="text-left font-normal text-ink-soft">
                  {partial ? `+${s.distanceM} m` : `KM${s.km}`}
                </th>
                <td className="px-2" aria-hidden="true">
                  <span className="block h-2 bg-grid">
                    <span
                      className="block h-full rounded-r-[4px]"
                      style={{
                        width: `${pct}%`,
                        background: s.km === fastest ? "var(--color-pink)" : "var(--color-cyan)",
                        opacity: partial ? 0.5 : 1,
                      }}
                    />
                  </span>
                </td>
                <td className="text-right font-bold">{formatPace(s.paceSPerKm)}</td>
                <td className="text-right text-ink-soft">{s.avgHr ?? "—"}</td>
                <td className="text-right text-sm text-ink-soft">
                  {s.elevGainM}/{s.elevLossM}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-ink-soft">
        Barre plus longue = plus rapide{fastest ? ` · en rose : km le plus rapide (KM${fastest})` : ""}. Dénivelé par km en
        mètres, estimé à partir de l’altitude (le total en haut est celui de Garmin).
      </p>
    </section>
  );
}

function SessionSkeleton() {
  const title = "font-display text-[15px] tracking-[3px]";
  return (
    <Loading label="Chargement de la séance">
      <div>
        <p className="inline-flex min-h-11 items-center text-sm font-bold tracking-[2px]">
          <Txt n={22} />
        </p>
        <div className="mt-1 flex flex-wrap items-baseline gap-3">
          <p className="font-display text-[36px] tracking-[2px]">
            <Txt n={9} />
          </p>
          <p className="border border-line px-2.5 py-0.5 text-sm font-bold tracking-[1px]">
            <Txt n={18} />
          </p>
          <p className="text-[15px]">
            <Txt n={30} />
          </p>
        </div>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
        {["Distance", "Durée", "Allure", "FC moy. / max", "Dénivelé", "Cadence"].map((label) => (
          <div key={label} className="border border-line bg-panel/80 p-3.5">
            <p className="text-[13px] tracking-[2px] text-ink-soft uppercase">{label}</p>
            <p className="mt-1 font-display text-[22px] font-extrabold">
              <Txt n={6} />
            </p>
          </div>
        ))}
      </div>
      <section className="panel-plain flex flex-wrap items-center gap-x-5 gap-y-2 px-[18px] py-3">
        <h2 className={`${title} text-cyan`}>RESSENTI</h2>
        <p className="min-w-0 flex-1 max-sm:order-last max-sm:basis-full">
          <Txt n={15} />
        </p>
        <p className="inline-flex min-h-11 items-center max-sm:ml-auto">
          <Txt n={18} />
        </p>
      </section>
      <AnalysisSkeleton />
      <div className="flex flex-wrap gap-5">
        <section className="min-w-0 flex-[1_1_420px] border border-cyan bg-[#070618] p-[18px]">
          <h2 className={`mb-2.5 ${title} text-cyan`}>TRACÉ GPS</h2>
          <Block className="h-[340px]" />
        </section>
        <section className="panel min-w-0 flex-[1_1_420px] p-[18px]" style={{ ["--glow" as string]: "var(--color-pink)" }}>
          <h2 className={`mb-2.5 ${title} text-pink`}>ALLURE &amp; FC</h2>
          <div className="flex flex-col gap-3">
            {["Allure (min/km)", "FC (bpm)"].map((label) => (
              <div key={label}>
                <p className="mb-1 text-sm">{label}</p>
                <Block className="h-[120px]" />
              </div>
            ))}
          </div>
        </section>
      </div>
      <div className="flex flex-wrap gap-5">
        <section className="panel-plain min-w-0 flex-[1_1_300px] p-[18px]">
          <h2 className={`mb-3 ${title} text-cyan`}>ZONES // FC</h2>
          <Block className="h-3" />
          <p className="mt-1.5 text-[13px]">
            <Txt n={42} />
          </p>
        </section>
        <section className="panel-plain flex min-w-0 flex-[1_1_300px] flex-col gap-1.5 p-[18px]">
          <p className="text-sm font-bold tracking-[2px]">
            <Txt n={14} />
          </p>
          <Block className="h-11" />
          <p className="text-xs">
            <Txt n={105} />
          </p>
        </section>
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <section className="min-w-0 flex-[2_1_460px] border border-line bg-panel/80 p-[18px]">
          <h2 className={`mb-2.5 ${title} text-cyan`}>SPLITS // KM PAR KM</h2>
          <div className="flex flex-col gap-1 pt-[26px] text-[15px]">
            {times(4, (i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-14">
                  <Txt n={3} />
                </span>
                <Block className="h-2 flex-1" />
                <span className="w-[168px] text-right">
                  <Txt n={16} />
                </span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs">
            <Txt n={170} />
          </p>
        </section>
        <section className="flex min-w-0 flex-[1_1_300px] flex-col gap-2.5 border-l-[3px] border-pink bg-pink/[0.07] p-[18px]">
          <h2 className={`${title} text-pink`}>CLAUDE // ANALYSE</h2>
          <p className="leading-normal">
            <Txt n={200} />
          </p>
        </section>
      </div>
    </Loading>
  );
}
