import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { OwnerOnly } from "@/components/owner-only";
import { Block, Ghost, Loading, times, Txt } from "@/components/skeleton";
import { HrZones, RunTypeForm } from "@/components/run-details";
import { formatDuration, formatKm, formatPace } from "@/lib/format";
import { getRun, listRuns, RUN_TYPES, type HistoryRun, type RunDetail, type RunType } from "@/lib/history";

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
          {/* Sur petit écran, la liste ouvre directement la page de la séance. */}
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
              return (
                <li key={r.id}>
                  {/* Grand écran : détail à côté de la liste. Petit écran : page de la séance. */}
                  <Link
                    href={href(filter, r.id)}
                    scroll={false}
                    aria-current={on ? "true" : undefined}
                    className={`${ROW} hidden lg:flex ${
                      on ? "border-pink shadow-[0_0_14px_color-mix(in_srgb,var(--color-pink)_40%,transparent)]" : "border-line hover:border-pink/60"
                    }`}
                  >
                    <RunRow run={r} />
                  </Link>
                  <Link href={`/seance/${r.id}`} className={`${ROW} flex border-line lg:hidden`}>
                    <RunRow run={r} />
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

const ROW =
  "min-h-[60px] items-center gap-2.5 border bg-panel/80 px-4 py-2.5 text-[17px] text-ink no-underline hover:text-ink sm:gap-3.5";

function RunRow({ run: r }: { run: HistoryRun }) {
  const t = typeInfo(r.type);
  return (
    <>
      <span className="w-[58px] shrink-0 sm:w-[74px]">
        <span className="block font-bold tracking-[1px] uppercase">{dayFmt.format(r.startedAt)}</span>
        <span className="block text-sm text-ink-soft">{dateFmt.format(r.startedAt).replace("/", ".")}</span>
      </span>
      <span
        className="border px-2 py-0.5 text-[13px] font-bold tracking-[1px] uppercase sm:px-2.5"
        style={{ borderColor: t.color, color: t.color }}
      >
        {t.label}
      </span>
      <span className="ml-auto flex shrink-0 flex-col text-right sm:flex-row sm:items-center sm:gap-3.5">
        <span className="font-display text-[15px] font-semibold sm:w-[84px]">{formatKm(r.distanceM)}</span>
        <span className="text-ink-soft sm:w-[84px]">{r.avgPaceSPerKm ? `${formatPace(r.avgPaceSPerKm)} /km` : "—"}</span>
      </span>
    </>
  );
}

function Detail({ run }: { run: RunDetail }) {
  const t = typeInfo(run.type);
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
      className="sticky top-4 hidden min-w-0 flex-[1_1_320px] flex-col gap-4 border border-cyan lg:flex bg-panel/90 p-6 shadow-[0_0_18px_color-mix(in_srgb,var(--color-cyan)_27%,transparent),inset_0_0_18px_color-mix(in_srgb,var(--color-cyan)_9%,transparent)]"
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
        <HrZones zones={run.hrZones} />
      </div>

      {run.claudeNote && (
        <p className="border-l-[3px] border-pink bg-pink/[0.07] px-3.5 py-3 leading-snug whitespace-pre-line">
          <strong className="tracking-[1px] text-pink">CLAUDE // </strong>
          {run.claudeNote}
        </p>
      )}

      <OwnerOnly>
        <RunTypeForm id={run.id} type={run.type} className="border-t border-line pt-4" />
      </OwnerOnly>

      <Link
        href={`/seance/${run.id}`}
        className="flex min-h-11 items-center justify-center border border-cyan font-bold tracking-[2px] text-cyan no-underline hover:bg-cyan/10 hover:text-cyan"
      >
        VOIR LA SÉANCE COMPLÈTE ›
      </Link>
    </aside>
  );
}

function HistorySkeleton() {
  return (
    <Loading label="Chargement de l’historique">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="glitch font-display text-[40px] tracking-[2px] text-white">ARCHIVES</h1>
          <p className="mt-1">
            <Txt n={11} />
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {["Tout", ...RUN_TYPES.filter((t) => t.key !== "autre").map((t) => t.label)].map((label) => (
            <Ghost key={label} className="px-4 uppercase">
              {label}
            </Ghost>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_460px] flex-col gap-5">
          {[3, 6, 8, 12].map((rows) => (
            <div key={rows}>
              <p className="mb-2 text-sm font-bold tracking-[3px]">
                <Txt n={13} />
              </p>
              <div className="flex flex-col gap-2">
                {times(rows, (i) => (
                  <div key={i} className="flex h-[69px] items-center gap-2.5 border border-line bg-panel/80 px-4 text-[17px] sm:gap-3.5">
                    <span className="w-[58px] shrink-0 sm:w-[74px]">
                      <Txt n={5} />
                      <span className="block text-sm">
                        <Txt n={5} />
                      </span>
                    </span>
                    <Block className="h-6 w-20" />
                    <span className="ml-auto">
                      <Txt n={14} />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="hidden min-w-0 flex-[1_1_320px] flex-col gap-4 border border-cyan bg-panel/90 p-6 lg:flex">
          <div>
            <p className="text-sm tracking-[2px]">
              <Txt n={26} />
            </p>
            <p className="mt-1 font-display text-xl tracking-[2px]">
              <Txt n={9} />
            </p>
            <p className="text-sm">
              <Txt n={24} />
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {["Distance", "Allure", "Durée", "FC moy. / max", "Dénivelé +", "Cadence (pas/min)"].map((label) => (
              <div key={label} className="border border-line p-2.5">
                <p className="text-[13px] tracking-[2px] text-ink-soft uppercase">{label}</p>
                <p className="text-[20px] font-bold">
                  <Txt n={8} />
                </p>
              </div>
            ))}
          </div>
          <div>
            <h3 className="mb-2 text-sm font-bold tracking-[2px]">ZONES FC</h3>
            <Block className="h-3" />
            <p className="mt-1.5 text-[13px]">
              <Txt n={42} />
            </p>
          </div>
          <Ghost className="text-[17px]">VOIR LA SÉANCE COMPLÈTE ›</Ghost>
        </div>
      </div>
    </Loading>
  );
}
