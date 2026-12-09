import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { formatDuration, formatKm, formatPace } from "@/lib/format";
import { getRun, listRuns, RUN_TYPES, type HistoryRun, type RunDetail, type RunType } from "@/lib/history";
import { setRunType } from "./actions";

export const metadata: Metadata = { title: "Historique" };

const dayFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", timeZone: "Europe/Paris" });
const dateFmt = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "Europe/Paris" });
const monthFmt = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "Europe/Paris" });
const longFmt = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});

const typeInfo = (t: RunType) => RUN_TYPES.find((x) => x.key === t)!;

type Search = { type?: string | string[]; seance?: string | string[] };

function href(type: RunType | null, seance?: number) {
  const q = new URLSearchParams();
  if (type) q.set("type", type);
  if (seance) q.set("seance", String(seance));
  const s = q.toString();
  return s ? `/historique?${s}` : "/historique";
}

export default function HistoryPage({ searchParams }: PageProps<"/historique">) {
  return (
    <main className="flex flex-col gap-6">
      <Suspense fallback={<HistorySkeleton />}>
        <History searchParams={searchParams as Promise<Search>} />
      </Suspense>
    </main>
  );
}

async function History({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const typeParam = typeof sp.type === "string" ? sp.type : null;
  const filter = RUN_TYPES.some((t) => t.key === typeParam) ? (typeParam as RunType) : null;

  const all = await listRuns();
  const runs = filter ? all.filter((r) => r.type === filter) : all;
  const wanted = Number(typeof sp.seance === "string" ? sp.seance : NaN);
  const selectedId = runs.some((r) => r.id === wanted) ? wanted : runs[0]?.id;
  const detail = selectedId ? await getRun(selectedId) : null;

  // Filtres : types présents en base, dans l'ordre de RUN_TYPES.
  const present = RUN_TYPES.filter((t) => all.some((r) => r.type === t.key));

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="glitch font-display text-[40px] tracking-[2px] text-white">ARCHIVES</h1>
          <p className="mt-1 text-ink-soft">
            {runs.length} séance{runs.length > 1 ? "s" : ""}
            {filter ? ` · ${typeInfo(filter).label.toLowerCase()}` : ""}
          </p>
        </div>
        <nav aria-label="Filtrer par type" className="flex flex-wrap gap-2">
          {[{ key: null, label: "Tout" }, ...present].map((t) => {
            const on = t.key === filter;
            return (
              <Link
                key={t.label}
                href={href(t.key)}
                scroll={false}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-11 items-center border px-4 text-sm font-bold tracking-[2px] uppercase no-underline ${
                  on
                    ? "border-cyan bg-cyan text-night shadow-[0_0_12px_var(--color-cyan)] hover:text-night"
                    : "border-line text-ink hover:border-cyan hover:text-ink"
                }`}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {runs.length === 0 ? (
        <p className="border border-line bg-panel/80 p-6 text-ink-soft">Aucune séance pour ce filtre.</p>
      ) : (
        <div className="flex flex-wrap items-start gap-5">
          <RunList runs={runs} selectedId={selectedId} filter={filter} />
          {detail && <Detail run={detail} />}
        </div>
      )}
    </>
  );
}

function RunList({ runs, selectedId, filter }: { runs: HistoryRun[]; selectedId?: number; filter: RunType | null }) {
  // Regroupement par mois.
  const groups: { month: string; runs: HistoryRun[] }[] = [];
  for (const r of runs) {
    const month = monthFmt.format(r.startedAt);
    if (groups.at(-1)?.month !== month) groups.push({ month, runs: [] });
    groups.at(-1)!.runs.push(r);
  }

  return (
    <section aria-label="Liste des séances" className="flex min-w-0 flex-[999_1_460px] flex-col gap-5">
      {groups.map((g) => (
        <div key={g.month}>
          <h2 className="mb-2 text-sm font-bold tracking-[3px] text-ink-soft uppercase">{g.month}</h2>
          <ul className="flex flex-col gap-2">
            {g.runs.map((r) => {
              const on = r.id === selectedId;
              const t = typeInfo(r.type);
              return (
                <li key={r.id}>
                  <Link
                    href={href(filter, r.id)}
                    scroll={false}
                    aria-current={on ? "true" : undefined}
                    className={`flex min-h-[60px] flex-wrap items-center gap-x-3.5 gap-y-1 border bg-panel/80 px-4 py-2.5 text-[17px] text-ink no-underline hover:text-ink ${
                      on ? "border-pink shadow-[0_0_14px_color-mix(in_srgb,var(--color-pink)_40%,transparent)]" : "border-line hover:border-pink/60"
                    }`}
                  >
                    <span className="w-[74px] shrink-0">
                      <span className="block font-bold tracking-[1px] uppercase">{dayFmt.format(r.startedAt)}</span>
                      <span className="block text-sm text-ink-soft">{dateFmt.format(r.startedAt).replace("/", ".")}</span>
                    </span>
                    <span
                      className="border px-2.5 py-0.5 text-[13px] font-bold tracking-[1px] uppercase"
                      style={{ borderColor: t.color, color: t.color }}
                    >
                      {t.label}
                    </span>
                    <span className="flex-1" />
                    <span className="w-[84px] text-right font-display text-[15px] font-semibold">{formatKm(r.distanceM)}</span>
                    <span className="w-[84px] text-right text-ink-soft">
                      {r.avgPaceSPerKm ? `${formatPace(r.avgPaceSPerKm)} /km` : "—"}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}

const ZONES = [
  { key: "z1", label: "Z1", color: "#4B3FA0" },
  { key: "z2", label: "Z2", color: "var(--color-cyan)" },
  { key: "z3", label: "Z3", color: "var(--color-violet)" },
  { key: "z4", label: "Z4", color: "var(--color-pink)" },
  { key: "z5", label: "Z5", color: "var(--color-yellow)" },
] as const;

function Detail({ run }: { run: RunDetail }) {
  const t = typeInfo(run.type);
  const zoneTotal = run.hrZones ? Object.values(run.hrZones).reduce((a, b) => a + b, 0) : 0;
  const pct = (k: (typeof ZONES)[number]["key"]) => (run.hrZones && zoneTotal ? (run.hrZones[k] / zoneTotal) * 100 : 0);

  const figures = [
    { label: "Distance", value: formatKm(run.distanceM) },
    { label: "Allure", value: run.avgPaceSPerKm ? `${formatPace(run.avgPaceSPerKm)} /km` : "—" },
    { label: "Durée", value: formatDuration(run.durationS) },
    { label: "FC moy. / max", value: run.avgHr ? `${run.avgHr}${run.maxHr ? ` / ${run.maxHr}` : ""}` : "—" },
    { label: "Dénivelé +", value: run.elevationGainM !== null ? `${Math.round(run.elevationGainM)} m` : "—" },
    { label: "Cadence (pas/min)", value: run.avgCadence ? String(run.avgCadence) : "—" },
  ];

  return (
    <aside
      aria-label="Détail de la séance"
      className="sticky top-4 flex min-w-0 flex-[1_1_320px] flex-col gap-4 border border-cyan bg-panel/90 p-6 shadow-[0_0_18px_color-mix(in_srgb,var(--color-cyan)_27%,transparent),inset_0_0_18px_color-mix(in_srgb,var(--color-cyan)_9%,transparent)]"
    >
      <div>
        <p className="text-sm tracking-[2px] text-ink-soft uppercase">{longFmt.format(run.startedAt)}</p>
        <h2 className="mt-1 font-display text-xl tracking-[2px] uppercase" style={{ color: t.color }}>
          {t.label}
        </h2>
        {run.name && <p className="text-sm text-ink-soft">{run.name}</p>}
      </div>

      <dl className="grid grid-cols-2 gap-2.5">
        {figures.map((f) => (
          <div key={f.label} className="border border-line p-2.5">
            <dt className="text-[13px] tracking-[2px] text-ink-soft uppercase">{f.label}</dt>
            <dd className="text-[20px] font-bold">{f.value}</dd>
          </div>
        ))}
      </dl>

      <div>
        <h3 className="mb-2 text-sm font-bold tracking-[2px]">ZONES FC</h3>
        {run.hrZones ? (
          <>
            <div className="flex h-3 gap-0.5" aria-hidden="true">
              {ZONES.map((z) =>
                pct(z.key) > 0 ? (
                  <div key={z.key} title={`${z.label} : ${Math.round(pct(z.key))} %`} style={{ width: `${pct(z.key)}%`, background: z.color }} />
                ) : null,
              )}
            </div>
            <ul className="mt-1.5 flex justify-between text-[13px] text-ink-soft">
              {ZONES.map((z) => (
                <li key={z.key} className="flex items-center gap-1">
                  <span aria-hidden="true" className="inline-block size-2" style={{ background: z.color }} />
                  {z.label} <span className="text-ink">{Math.round(pct(z.key))} %</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-ink-soft">Pas de données cardiaques.</p>
        )}
      </div>

      {run.claudeNote && (
        <p className="border-l-[3px] border-pink bg-pink/[0.07] px-3.5 py-3 leading-snug">
          <strong className="tracking-[1px] text-pink">CLAUDE // </strong>
          {run.claudeNote}
        </p>
      )}

      <form action={setRunType} className="flex flex-col gap-1.5 border-t border-line pt-4">
        <input type="hidden" name="id" value={run.id} />
        <label htmlFor="run-type" className="text-sm font-bold tracking-[2px] text-ink-soft">
          TYPE DE SÉANCE
        </label>
        <div className="flex gap-2">
          <select
            key={`${run.id}-${run.type}`}
            id="run-type"
            name="type"
            defaultValue={run.type}
            className="min-h-11 min-w-0 flex-1 border border-line bg-night px-3 text-[17px] text-ink [color-scheme:dark] focus:border-cyan focus:outline-none"
          >
            {RUN_TYPES.map((x) => (
              <option key={x.key} value={x.key}>
                {x.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="min-h-11 cursor-pointer border border-cyan px-4 text-sm font-bold tracking-[2px] text-cyan hover:bg-cyan/10"
          >
            CORRIGER
          </button>
        </div>
        <p className="text-xs text-ink-soft">
          Le type est deviné à l’import (nom, distance, durée). Une correction n’est pas écrasée par la synchro.
        </p>
      </form>

      <span
        aria-disabled="true"
        className="flex min-h-11 cursor-not-allowed items-center justify-center border border-cyan/40 font-bold tracking-[2px] text-cyan/40 line-through decoration-pink/70"
        title="Bientôt disponible"
      >
        VOIR LA SÉANCE COMPLÈTE ›
      </span>
    </aside>
  );
}

function HistorySkeleton() {
  const block = "animate-pulse border border-line bg-panel/60";
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Chargement de l’historique">
      <h1 className="glitch font-display text-[40px] tracking-[2px] text-white">ARCHIVES</h1>
      <div className="flex flex-wrap gap-5">
        <div className="flex flex-[999_1_460px] flex-col gap-2">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className={`${block} h-[60px]`} />
          ))}
        </div>
        <div className={`${block} h-[560px] flex-[1_1_320px]`} />
      </div>
    </div>
  );
}
