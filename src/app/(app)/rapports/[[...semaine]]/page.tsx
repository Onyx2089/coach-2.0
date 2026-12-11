import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { OwnerOnly } from "@/components/owner-only";
import { Ghost, Loading, times, Txt } from "@/components/skeleton";
import { notFound } from "next/navigation";
import { addDays, dayAsDate, isoWeek } from "@/lib/dates";
import { formatDuration, formatKm, formatPace } from "@/lib/format";
import { RUN_TYPES } from "@/lib/history";
import { getReport, listReports, type Report, type ReportListItem, type ReportRun } from "@/lib/reports";

export const metadata: Metadata = { title: "Rapports" };

const DAYS = ["LUN.", "MAR.", "MER.", "JEU.", "VEN.", "SAM.", "DIM."];

const dayMonth = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
const generatedFmt = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});

const runDay = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" });

const dotted = (ymd: string) => dayMonth.format(dayAsDate(ymd)).replace("/", ".");

export default function ReportsPage({ params }: PageProps<"/rapports/[[...semaine]]">) {
  return (
    <Suspense fallback={<ReportsSkeleton />}>
      <Reports params={params} />
    </Suspense>
  );
}

async function Reports({ params }: { params: PageProps<"/rapports/[[...semaine]]">["params"] }) {
  const { semaine } = await params;
  if (semaine && (semaine.length > 1 || !/^\d{4}-\d{2}-\d{2}$/.test(semaine[0]))) notFound();
  const week = semaine?.[0];

  const [list, report] = await Promise.all([listReports(), getReport(week)]);
  if (week && !report) notFound();

  return (
    <main className="flex flex-col gap-6">
      <div>
        <p className="text-sm font-semibold tracking-[3px] text-cyan uppercase">
          Comptes rendus hebdo · générés par Claude chaque lundi
        </p>
        <h1 className="glitch mt-1 font-display text-[44px] tracking-[2px] text-white">REPORTS</h1>
      </div>

      {report ? (
        <div className="flex flex-wrap items-start gap-6">
          <Archives list={list} current={report.weekStart} />
          <ReportView report={report} />
        </div>
      ) : (
        <section className="panel p-8" style={{ ["--glow" as string]: "var(--color-pink)" }}>
          <h2 className="font-display text-base tracking-[3px] text-pink">AUCUN RAPPORT // POUR L’INSTANT</h2>
          <p className="mt-3 max-w-2xl leading-relaxed text-ink-soft">
            Chaque lundi matin, Claude analysera ta semaine de course (volume, allures, zones cardiaques,
            comparaison avec les semaines précédentes) et proposera le programme de la semaine suivante.
            Les rapports apparaîtront ici.
          </p>
        </section>
      )}
    </main>
  );
}

function Archives({ list, current }: { list: ReportListItem[]; current: string }) {
  return (
    <nav aria-label="Rapports précédents" className="flex flex-[1_1_220px] flex-col gap-2.5 sm:max-w-[280px]">
      <h2 className="text-sm font-bold tracking-[3px] text-cyan">ARCHIVES //</h2>
      <ul className="flex flex-col gap-2.5">
        {list.map((w) => {
          const on = w.weekStart === current;
          return (
            <li key={w.weekStart}>
              <Link
                href={`/rapports/${w.weekStart}`}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-11 flex-col gap-0.5 border bg-panel/80 px-3.5 py-3 text-ink no-underline hover:text-ink ${
                  on ? "border-cyan shadow-[0_0_12px_color-mix(in_srgb,var(--color-cyan)_40%,transparent)]" : "border-line hover:border-cyan/60"
                }`}
              >
                <span className="text-[17px] font-bold tracking-[1px]">
                  S{isoWeek(w.weekStart)} · {dotted(w.weekStart)}
                </span>
                <span className="text-sm text-ink-soft">
                  {formatKm(w.distanceM)} · {w.sessions} séance{w.sessions > 1 ? "s" : ""}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function ReportView({ report }: { report: Report }) {
  const s = report.stats;
  const nextWeek = addDays(report.weekStart, 7);
  const paragraphs = report.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

  const figures = [
    { label: "Distance", value: formatKm(s.distanceM ?? 0).toUpperCase() },
    {
      label: "Séances",
      value: s.sessionsPlanned ? `${s.sessions} / ${s.sessionsPlanned}` : String(s.sessions ?? 0),
    },
    {
      label: "Facile / intense",
      value: typeof s.easyPct === "number" ? `${Math.round(s.easyPct)} / ${100 - Math.round(s.easyPct)}` : "—",
    },
  ];

  return (
    <article
      className="flex min-w-0 flex-[999_1_480px] flex-col gap-[22px] border border-pink bg-panel/90 p-5 sm:p-[30px] shadow-[0_0_22px_color-mix(in_srgb,var(--color-pink)_27%,transparent),inset_0_0_22px_color-mix(in_srgb,var(--color-pink)_9%,transparent)]"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-bold tracking-[3px] text-pink uppercase">
            Claude.ai // {generatedFmt.format(report.generatedAt).replace(/\//g, ".")}
          </p>
          <h2 className="mt-1.5 font-display text-[25px] leading-[1.15] sm:text-[30px] tracking-[2px] text-white [text-shadow:2px_0_var(--color-pink),-2px_0_var(--color-cyan)]">
            RAPPORT_S{isoWeek(report.weekStart)}
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Semaine du {dotted(report.weekStart)} au {dotted(addDays(report.weekStart, 6))}
          </p>
        </div>
        <OwnerOnly>
          <div className="flex flex-col gap-1 sm:items-end">
            <div className="flex flex-wrap gap-2">
              {["RÉGÉNÉRER", "ENVOYER PAR MAIL"].map((label) => (
                <button
                  key={label}
                  type="button"
                  disabled
                  aria-describedby="actions-soon"
                  className="min-h-11 cursor-not-allowed border border-cyan/50 bg-transparent px-4 text-sm font-bold tracking-[2px] text-cyan/50"
                >
                  {label}
                </button>
              ))}
            </div>
            <span id="actions-soon" className="text-xs text-ink-soft">
              Disponible avec la génération par Claude
            </span>
          </div>
        </OwnerOnly>
      </header>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(140px,1fr))]">
        {figures.map((f) => (
          <div key={f.label} className="border border-line p-3">
            <dt className="text-[13px] tracking-[2px] text-ink-soft uppercase">{f.label}</dt>
            <dd className="font-display text-[22px] font-extrabold">{f.value}</dd>
          </div>
        ))}
        <div className="border border-pink p-3">
          <dt className="text-[13px] tracking-[2px] text-pink">SCORE</dt>
          <dd className="font-display text-[22px] font-extrabold">
            {report.score !== null ? `${report.score} / 10` : "—"}
          </dd>
        </div>
      </dl>

      <section>
        <h3 className="mb-2 font-display text-[15px] tracking-[3px] text-cyan">EN BREF</h3>
        <div className="flex flex-col gap-3 text-lg leading-normal">
          {paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      </section>

      {(report.strengths.length > 0 || report.watchouts.length > 0) && (
        <div className="flex flex-wrap gap-4">
          {report.strengths.length > 0 && (
            <section className="flex-[1_1_260px] border-l-[3px] border-cyan bg-cyan/[0.07] px-[18px] py-3.5">
              <h3 className="mb-1.5 text-[15px] font-bold tracking-[2px] text-cyan">+ POINTS FORTS</h3>
              <ul className="flex flex-col gap-1">
                {report.strengths.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </section>
          )}
          {report.watchouts.length > 0 && (
            <section className="flex-[1_1_260px] border-l-[3px] border-pink bg-pink/[0.07] px-[18px] py-3.5">
              <h3 className="mb-1.5 text-[15px] font-bold tracking-[2px] text-pink">! À SURVEILLER</h3>
              <ul className="flex flex-col gap-1">
                {report.watchouts.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {report.runs.length > 0 && <Runs runs={report.runs} />}

      {report.nextWeekPlan.length > 0 && (
        <section>
          <h3 className="mb-3 font-display text-[15px] tracking-[3px] text-cyan">
            PROGRAMME // SEMAINE {isoWeek(nextWeek)}
          </h3>
          <ol className="flex flex-col gap-2">
            {[...report.nextWeekPlan]
              .sort((a, b) => a.day - b.day)
              .map((p) => (
                <li key={`${p.day}-${p.title}`} className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border border-line px-3.5 py-2.5">
                  <span className="w-14 shrink-0 font-bold tracking-[1px] text-pink">{DAYS[p.day - 1] ?? "?"}</span>
                  <span className="flex-1">{p.title}</span>
                  {p.detail && <span className="text-[15px] text-ink-soft">{p.detail}</span>}
                </li>
              ))}
          </ol>
        </section>
      )}

      <OwnerOnly>
        <form className="flex flex-wrap gap-2.5 border-t border-line pt-5" aria-describedby="ask-soon">
          <label htmlFor="q" className="sr-only">
            Poser une question à Claude sur cette semaine
          </label>
          <input
            id="q"
            disabled
            placeholder="> Poser une question à Claude sur cette semaine…"
            className="min-h-11 flex-[1_1_300px] cursor-not-allowed border border-cyan/50 bg-night px-3.5 text-[17px] text-ink placeholder:text-ink-soft/70"
          />
          <button
            type="button"
            disabled
            className="min-h-11 cursor-not-allowed bg-pink/50 px-5 text-[15px] font-bold tracking-[2px] text-night"
          >
            ENVOYER
          </button>
          <span id="ask-soon" className="w-full text-xs text-ink-soft">
            Les questions à Claude arriveront avec l’écran Coach.
          </span>
        </form>
      </OwnerOnly>
    </article>
  );
}

/** Compte rendu de chaque séance de la semaine. */
function Runs({ runs }: { runs: ReportRun[] }) {
  return (
    <section>
      <h3 className="mb-3 font-display text-[15px] tracking-[3px] text-cyan">SÉANCE PAR SÉANCE</h3>
      <ol className="flex flex-col gap-3">
        {runs.map((r) => {
          const type = RUN_TYPES.find((t) => t.key === r.type);
          return (
            <li key={r.id} className="flex flex-col gap-2 border border-line border-l-[3px] px-[18px] py-3.5" style={{ borderLeftColor: type?.color }}>
              <h4 className="text-lg leading-tight font-bold first-letter:uppercase">
                {runDay.format(r.startedAt)}
                <span style={{ color: type?.color }}> · {type?.label}</span>
              </h4>
              <p className="text-ink-soft">
                {formatKm(r.distanceM)} en {formatDuration(r.durationS)}
                {r.avgPaceSPerKm !== null && ` · ${formatPace(r.avgPaceSPerKm)} /km`}
                {r.avgHr !== null && ` · ${r.avgHr} bpm`}
              </p>
              {r.note ? (
                r.note.split(/\n\s*\n/).map((p, i) => (
                  <p key={i} className="text-lg leading-normal">
                    {p}
                  </p>
                ))
              ) : (
                <p className="text-ink-soft">Pas encore de compte rendu pour cette séance.</p>
              )}
              <Link href={`/seance/${r.id}`} className="inline-flex min-h-11 items-center self-start">
                Voir la séance ›
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function ReportsSkeleton() {
  return (
    <main>
      <Loading label="Chargement des rapports">
        <div>
          <p className="text-sm font-semibold tracking-[3px] text-cyan uppercase">
            Comptes rendus hebdo · générés par Claude chaque lundi
          </p>
          <h1 className="glitch mt-1 font-display text-[44px] tracking-[2px] text-white">REPORTS</h1>
        </div>
        <div className="flex flex-wrap items-start gap-6">
          <div className="flex flex-[1_1_220px] flex-col gap-2.5 sm:max-w-[280px]">
            <h2 className="text-sm font-bold tracking-[3px] text-cyan">ARCHIVES //</h2>
            {times(2, (i) => (
              <div key={i} className="flex flex-col gap-0.5 border border-line bg-panel/80 px-3.5 py-3">
                <p className="text-[17px] font-bold tracking-[1px]">
                  <Txt n={11} />
                </p>
                <p className="text-sm">
                  <Txt n={20} />
                </p>
              </div>
            ))}
          </div>
          <article className="flex min-w-0 flex-[999_1_480px] flex-col gap-[22px] border border-pink bg-panel/90 p-5 sm:p-[30px]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold tracking-[3px]">
                  <Txt n={26} />
                </p>
                <p className="mt-1.5 font-display text-[25px] leading-[1.15] tracking-[2px] sm:text-[30px]">
                  <Txt n={11} />
                </p>
                <p className="mt-1 text-sm">
                  <Txt n={27} />
                </p>
              </div>
              <div className="flex flex-col gap-1 sm:items-end">
                <div className="flex flex-wrap gap-2">
                  <Ghost className="px-4">RÉGÉNÉRER</Ghost>
                  <Ghost className="px-4">ENVOYER PAR MAIL</Ghost>
                </div>
                <p className="text-xs">
                  <Txt n={38} />
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(140px,1fr))]">
              {["Distance", "Séances", "Facile / intense", "Score"].map((label) => (
                <div key={label} className="border border-line p-3">
                  <p className="text-[13px] tracking-[2px] text-ink-soft uppercase">{label}</p>
                  <p className="font-display text-[22px] font-extrabold">
                    <Txt n={6} />
                  </p>
                </div>
              ))}
            </div>
            <section>
              <h3 className="mb-2 font-display text-[15px] tracking-[3px] text-cyan">EN BREF</h3>
              <div className="flex flex-col gap-3 text-lg leading-normal">
                {times(3, (i) => (
                  <p key={i}>
                    <Txt n={300} />
                  </p>
                ))}
              </div>
            </section>
            <div className="flex flex-wrap gap-4">
              {["border-cyan bg-cyan/[0.07]", "border-pink bg-pink/[0.07]"].map((color) => (
                <div key={color} className={`flex-[1_1_260px] border-l-[3px] px-[18px] py-3.5 ${color}`}>
                  <p className="mb-1.5 text-[15px] font-bold">
                    <Txt n={15} />
                  </p>
                  <p>
                    <Txt n={130} />
                  </p>
                </div>
              ))}
            </div>
            <section>
              <h3 className="mb-3 font-display text-[15px] tracking-[3px] text-cyan">SÉANCE PAR SÉANCE</h3>
              <div className="flex flex-col gap-3">
                {times(2, (i) => (
                  <div key={i} className="flex flex-col gap-2 border border-l-[3px] border-line px-[18px] py-3.5">
                    <p className="text-lg leading-tight font-bold">
                      <Txt n={30} />
                    </p>
                    <p>
                      <Txt n={44} />
                    </p>
                    <p className="text-lg leading-normal">
                      <Txt n={380} />
                    </p>
                    <p className="inline-flex min-h-11 items-center">
                      <Txt n={15} />
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </article>
        </div>
      </Loading>
    </main>
  );
}
