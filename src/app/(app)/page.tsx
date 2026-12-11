import { Suspense, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { Adjustment } from "@/components/adjustment";
import { OwnerOnly } from "@/components/owner-only";
import { Block, Ghost, Loading, times, Txt } from "@/components/skeleton";
import { SyncButton } from "@/components/sync-button";
import { getRunToRate, type FeelingRun } from "@/lib/feeling";
import { getPlan, type PlanSession, type PlanView } from "@/lib/plan";
import { SESSION_LABELS, sessionDay, sessionName, sessionSize } from "@/lib/training/labels";
import { getDashboard, type DashboardData, type DashboardRun, type RunType } from "@/lib/dashboard";
import { addDays, parisDay } from "@/lib/dates";
import {
  formatDay,
  formatDuration,
  formatDurationCompact,
  formatKm,
  formatPace,
} from "@/lib/format";

const CYAN = "var(--color-cyan)";
const PINK = "var(--color-pink)";

const RUN_TYPES: Record<RunType, { label: string; color: string }> = {
  footing: { label: "Footing", color: CYAN },
  fractionne: { label: "Fractionné", color: PINK },
  sortie_longue: { label: "Sortie longue", color: "var(--color-orange)" },
  course: { label: "Course", color: "var(--color-violet)" },
  autre: { label: "Autre", color: "var(--color-ink-soft)" },
};

const glow = (color: string) => ({ "--glow": color }) as CSSProperties;

const dayMonth = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "Europe/Paris" });
const syncFmt = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});
const longDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });

const dotted = (d: Date) => dayMonth.format(d).replace("/", ".");
const signed = (n: number, unit: string) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n)}${unit}`;

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const [data, plan, toRate] = await Promise.all([getDashboard(), getPlan(), getRunToRate()]);
  const week = plan?.weeks.find((w) => w.number === plan.currentWeek);
  return (
    <DashboardView data={data} planned={week?.sessions ?? []}>
      <OwnerOnly>
        {plan?.adjustment && <Adjustment {...plan.adjustment} cycle={plan.aim !== null} />}
        {toRate && <RateRun run={toRate} />}
      </OwnerOnly>
      {data.lastRun && <LastSession run={data.lastRun} />}
      <NextSession plan={plan} />
    </DashboardView>
  );
}

/** Rappel : la dernière séance n'a pas encore de ressenti. */
function RateRun({ run }: { run: FeelingRun }) {
  return (
    <section className="panel-plain flex flex-wrap items-center gap-x-6 gap-y-3 px-[22px] py-3">
      <p className="min-w-0 flex-[1_1_320px]">
        <strong>Comment c’était ?</strong>{" "}
        <span className="text-ink-soft">
          {sessionDay(run.date)} · {SESSION_LABELS[run.type]} {formatKm(run.distanceM)}
        </span>
      </p>
      <Link href={`/ressenti?seance=${run.id}`} className="inline-flex min-h-11 items-center font-bold">
        Noter mon ressenti ›
      </Link>
    </section>
  );
}

/** Dernière séance courue. */
function LastSession({ run }: { run: DashboardRun }) {
  return (
    <section className="panel-plain flex flex-wrap items-center gap-x-6 gap-y-3 px-[22px] py-[18px]">
      <div className="min-w-0 flex-[1_1_320px]">
        <h2 className="font-display text-base tracking-[3px] text-cyan">DERNIÈRE // SÉANCE</h2>
        <p className="mt-2 text-xl font-bold">
          {sessionDay(parisDay(run.startedAt).ymd)} · {SESSION_LABELS[run.type]} {formatDuration(run.durationS)}
          <span className="text-base font-semibold text-ink-soft">
            {" "}
            · {formatKm(run.distanceM)}
            {run.avgPaceSPerKm ? ` · ${formatPace(run.avgPaceSPerKm)} /km` : ""}
          </span>
        </p>
      </div>
      <Link
        href={`/seance/${run.id}`}
        className="inline-flex min-h-11 items-center justify-center border border-cyan px-5 font-bold tracking-[2px] text-cyan no-underline hover:bg-cyan/10 hover:text-cyan"
      >
        VOIR LA SÉANCE ›
      </Link>
    </section>
  );
}

/** Séance du jour ou prochaine séance du plan ; invite à créer un plan s'il manque ou s'il est terminé. */
function NextSession({ plan }: { plan: PlanView | null }) {
  const s = plan?.next;
  // Dernières séances du plan passées, mais sa dernière semaine n'est pas finie.
  if (plan && !s && plan.today < addDays([...plan.weeks, ...plan.recovery].at(-1)!.start, 7)) return null;
  const today = s && s.date === plan.today;
  const panel = (
    <section className="panel flex flex-wrap items-center gap-x-6 gap-y-3 px-[22px] py-[18px]">
      <div className="min-w-0 flex-[1_1_320px]">
        <h2 className="font-display text-base tracking-[3px] text-cyan">
          {s ? (today ? "SÉANCE // AUJOURD’HUI" : "PROCHAINE // SÉANCE") : plan ? "PLAN // TERMINÉ" : "PLAN // À CRÉER"}
        </h2>
        {s ? (
          <>
            <p className="mt-2 text-xl font-bold">
              {today ? "" : `${sessionDay(s.date)} · `}
              {sessionName(s)} {sessionSize(s.targetDurationS, s.targetDistanceM)}
              {s.targetDurationS !== null && (
                <span className="text-base font-semibold text-ink-soft"> · environ {formatKm(s.targetDistanceM)}</span>
              )}
            </p>
            <p className="mt-1 leading-snug text-ink-soft">{s.description}</p>
          </>
        ) : (
          <p className="mt-2">{plan ? "Bravo, tu es au bout. " : ""}Crée un plan une course, ou pour progresser.</p>
        )}
      </div>
      <Link
        href="/plan"
        className="inline-flex min-h-11 items-center justify-center border border-cyan px-5 font-bold tracking-[2px] text-cyan no-underline hover:bg-cyan/10 hover:text-cyan"
      >
        {s ? "VOIR LE PLAN ›" : "CRÉER UN PLAN ›"}
      </Link>
    </section>
  );
  return s ? panel : <OwnerOnly>{panel}</OwnerOnly>;
}

function DashboardView({
  data,
  planned,
  children,
}: {
  data: DashboardData;
  /** Séances prévues cette semaine, courses comprises. */
  planned: PlanSession[];
  children: ReactNode;
}) {
  const { kpis, cycle } = data;
  // Plan de progression : il passe avant une course principale déjà courue.
  const goal = cycle ? null : data.goal;
  const cur = kpis.current;
  const prev = kpis.previous;
  // Les séances prévues qui sont faites, pas toutes les courses : une sortie en plus ne remplit pas le plan.
  const done = planned.filter((s) => s.state === "fait").length;
  const missed = planned.filter((s) => s.state === "manque").length;
  const toDo = planned.length - done - missed;

  const kpiCards = [
    {
      label: "Distance",
      value: formatKm(cur.distanceM).toUpperCase(),
      delta: prev
        ? signed(Math.round(((cur.distanceM - prev.distanceM) / prev.distanceM) * 100), " %")
        : "—",
      color: CYAN,
    },
    {
      label: "Séances",
      value: planned.length ? `${done} / ${planned.length}` : String(cur.sessions),
      delta: planned.length
        ? toDo
          ? `${toDo} à faire`
          : missed
            ? `${missed} manquée${missed > 1 ? "s" : ""}`
            : "Objectif OK"
        : prev
          ? `${prev.sessions} sem. dernière`
          : "—",
      color: CYAN,
    },
    {
      label: "Temps",
      value: formatDurationCompact(cur.durationS),
      delta: prev ? signed(Math.round((cur.durationS - prev.durationS) / 60), " min") : "—",
      color: PINK,
    },
    {
      label: "Allure",
      value: cur.avgPaceSPerKm ? formatPace(cur.avgPaceSPerKm) : "—:—",
      // Allure : une baisse = plus rapide.
      delta:
        cur.avgPaceSPerKm && prev?.avgPaceSPerKm
          ? signed(Math.round(cur.avgPaceSPerKm - prev.avgPaceSPerKm), " s/km")
          : "—",
      color: PINK,
    },
  ];

  const maxKm = Math.max(10, ...data.volume.map((w) => w.km));
  const step = cycle ?? goal;
  const progress = step?.currentWeek && step.totalWeeks ? Math.round((step.currentWeek / step.totalWeeks) * 100) : null;

  return (
    <main className="flex flex-col gap-6">
      {/* En-tête de page */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold tracking-[3px] text-cyan uppercase">
            Semaine {data.week.number} · {dotted(data.week.start)} → {dotted(data.week.end)}
          </p>
          <h1 className="glitch mt-1 font-display text-[44px] tracking-[2px] text-white">RUN_LOG</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 text-sm tracking-[1px] text-ink-soft uppercase">
            <span
              aria-hidden
              className={`size-2 rounded-full ${
                data.garmin.configured
                  ? "bg-green shadow-[0_0_8px_var(--color-green)]"
                  : "bg-pink shadow-[0_0_8px_var(--color-pink)]"
              }`}
            />
            {data.garmin.configured
              ? data.garmin.lastSyncAt
                ? `Garmin link · sync ${syncFmt.format(data.garmin.lastSyncAt).replace("/", ".").replace(" ", " à ")}`
                : "Garmin link · jamais synchronisé"
              : "Garmin non configuré"}
          </span>
          {data.garmin.configured && (
            <OwnerOnly>
              <SyncButton />
            </OwnerOnly>
          )}
        </div>
      </div>

      {children}

      {/* KPI */}
      <section aria-label="Chiffres clés" className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(200px,1fr))] sm:gap-4">
        {kpiCards.map((k) => (
          <div
            key={k.label}
            className="min-w-0 border bg-panel/80 p-3.5 sm:p-[18px]"
            style={{ borderColor: k.color, boxShadow: `0 0 14px color-mix(in srgb, ${k.color} 27%, transparent)` }}
          >
            <div className="text-sm tracking-[2px] text-ink-soft uppercase">{k.label}</div>
            <div className="mt-1.5 font-display text-[22px] font-extrabold whitespace-nowrap text-white sm:text-[30px]">{k.value}</div>
            <div className="mt-1 text-[15px] font-bold uppercase" style={{ color: k.color }}>
              {k.delta}
            </div>
          </div>
        ))}
      </section>

      <div className="flex flex-wrap gap-5">
        {/* Volume sur 8 semaines */}
        <section className="panel min-w-0 flex-[2_1_460px] p-[22px]">
          <h2 className="font-display text-base tracking-[3px] text-cyan">VOLUME // 8 SEMAINES</h2>
          <div
            role="img"
            aria-label={`Volume hebdomadaire sur 8 semaines : ${data.volume
              .map((w) => `${w.label} ${Math.round(w.km)} km`)
              .join(", ")}`}
            className="mt-[18px] flex h-[180px] items-end gap-3.5"
          >
            {data.volume.map((w, i) => {
              const current = i === data.volume.length - 1;
              const color = current ? PINK : CYAN;
              return (
                <div key={w.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                  <span className="text-sm text-ink-soft">{Math.round(w.km)}</span>
                  <div
                    className="w-full"
                    style={{
                      height: `${Math.max(2, Math.round((w.km / maxKm) * 120))}px`,
                      background: color,
                      boxShadow: `0 0 12px ${current ? color : "color-mix(in srgb, var(--color-cyan) 53%, transparent)"}`,
                      opacity: w.km ? (current ? 1 : 0.75) : 0.25,
                    }}
                  />
                  <span className="text-[13px] text-ink-soft">{w.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Résumé du rapport Claude */}
        <section className="panel flex min-w-0 flex-[1_1_320px] flex-col gap-3 p-[22px]" style={glow(PINK)}>
          <h2 className="font-display text-base tracking-[3px] text-pink">CLAUDE.AI // RAPPORT</h2>
          {data.report ? (
            <>
              {data.report.summary && <p className="leading-[1.45]">{data.report.summary}</p>}
              <ul className="flex flex-col gap-1">
                {data.report.strengths.map((s) => (
                  <li key={s}>
                    <span aria-hidden className="font-bold text-cyan">+ </span>
                    <span className="sr-only">Point fort : </span>
                    {s}
                  </li>
                ))}
                {data.report.watchouts.map((s) => (
                  <li key={s}>
                    <span aria-hidden className="font-bold text-pink">! </span>
                    <span className="sr-only">À surveiller : </span>
                    {s}
                  </li>
                ))}
              </ul>
              <Link
                href="/rapports"
                className="mt-auto inline-flex min-h-11 items-center justify-center border border-pink font-bold tracking-[2px] text-pink no-underline hover:bg-pink/10 hover:text-pink"
              >
                LIRE LE RAPPORT ›
              </Link>
            </>
          ) : (
            <p className="leading-[1.45] text-ink-soft">
              Pas encore de rapport. Le premier compte rendu sera généré lundi matin à partir de tes séances.
            </p>
          )}
        </section>
      </div>

      {/* Objectif */}
      <section className="panel-plain flex flex-wrap items-center gap-5 px-[22px] py-[18px]">
        {step ? (
          <>
            <h2 className="font-display text-[15px] tracking-[2px] text-cyan uppercase">{cycle ? cycle.name : `Mission : ${goal!.race}`}</h2>
            {goal && (
              <div className="text-ink-soft">
                {longDate.format(new Date(`${goal.raceDate}T12:00:00Z`))}
                {goal.targetTimeS ? ` · objectif ${formatDuration(goal.targetTimeS)}` : ""}
              </div>
            )}
            {progress !== null && (
              <>
                <div
                  role="progressbar"
                  aria-label="Avancement du plan"
                  aria-valuenow={progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-2.5 flex-[1_1_240px] border border-line bg-grid"
                >
                  <div className="h-full bg-pink shadow-[0_0_10px_var(--color-pink)]" style={{ width: `${progress}%` }} />
                </div>
                <div className="font-bold">
                  {progress} % · SEM. {step.currentWeek}/{step.totalWeeks}
                </div>
              </>
            )}
          </>
        ) : (
          <>
            <h2 className="font-display text-[15px] tracking-[2px] text-cyan uppercase">Mission : à définir</h2>
            <div className="text-ink-soft">Aucun objectif de course enregistré pour l’instant.</div>
          </>
        )}
      </section>

      {/* Séances de la semaine */}
      <section className="panel-plain p-[22px]">
        <h2 className="mb-3.5 font-display text-base tracking-[3px] text-cyan">SÉANCES // CETTE SEMAINE</h2>
        {data.runs.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-base">
              <thead>
                <tr className="text-left text-[13px] tracking-[2px] text-ink-soft">
                  {["Jour", "Type", "Distance", "Durée", "Allure", "FC moy."].map((h) => (
                    <th key={h} scope="col" className="p-2 font-semibold uppercase">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.runs.map((r) => {
                  const t = RUN_TYPES[r.type];
                  return (
                    <tr key={r.id} className="border-t border-line-soft">
                      <td className="px-2 py-3 font-bold">{formatDay(r.startedAt)}</td>
                      <td className="px-2 py-3">
                        <span
                          className="inline-block border px-2.5 py-0.5 text-[13px] font-bold tracking-[1px] uppercase"
                          style={{ borderColor: t.color, color: t.color }}
                        >
                          {t.label}
                        </span>
                      </td>
                      <td className="px-2 py-3">{formatKm(r.distanceM)}</td>
                      <td className="px-2 py-3">{formatDuration(r.durationS)}</td>
                      <td className="px-2 py-3">{r.avgPaceSPerKm ? `${formatPace(r.avgPaceSPerKm)} /km` : "—"}</td>
                      <td className="px-2 py-3">{r.avgHr ? `${r.avgHr} bpm` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-ink-soft">Aucune séance cette semaine pour l’instant.</p>
        )}
      </section>
    </main>
  );
}

function DashboardSkeleton() {
  const panel = "flex flex-wrap items-center gap-x-6 gap-y-3 px-[22px] py-[18px]";
  return (
    <main>
      <Loading label="Chargement du tableau de bord">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold tracking-[3px] uppercase">
              <Txt n={24} />
            </p>
            <h1 className="glitch mt-1 font-display text-[44px] tracking-[2px] text-white">RUN_LOG</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm tracking-[1px] uppercase">
              <Txt n={34} />
            </span>
            <Ghost className="px-[18px] text-[15px]">SYNCHRONISER</Ghost>
          </div>
        </div>

        <section className={`panel-plain ${panel}`}>
          <div className="min-w-0 flex-[1_1_320px]">
            <h2 className="font-display text-base tracking-[3px] text-cyan">DERNIÈRE // SÉANCE</h2>
            <p className="mt-2 text-xl font-bold">
              <Txt n={44} />
            </p>
          </div>
          <Ghost className="px-5 text-[17px]">VOIR LA SÉANCE ›</Ghost>
        </section>
        <section className={`panel ${panel}`}>
          <div className="min-w-0 flex-[1_1_320px]">
            <h2 className="font-display text-base tracking-[3px] text-cyan">PROCHAINE // SÉANCE</h2>
            <p className="mt-2 text-xl font-bold">
              <Txt n={42} />
            </p>
            <p className="mt-1 leading-snug">
              <Txt n={40} />
            </p>
          </div>
          <Ghost className="px-5 text-[17px]">VOIR LE PLAN ›</Ghost>
        </section>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(200px,1fr))] sm:gap-4">
          {["Distance", "Séances", "Temps", "Allure"].map((label) => (
            <div key={label} className="min-w-0 border border-line bg-panel/80 p-3.5 sm:p-[18px]">
              <div className="text-sm tracking-[2px] text-ink-soft uppercase">{label}</div>
              <div className="mt-1.5 font-display text-[22px] font-extrabold whitespace-nowrap sm:text-[30px]">
                <Txt n={6} />
              </div>
              <div className="mt-1 text-[15px] font-bold">
                <Txt n={9} />
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-5">
          <section className="panel min-w-0 flex-[2_1_460px] p-[22px]">
            <h2 className="font-display text-base tracking-[3px] text-cyan">VOLUME // 8 SEMAINES</h2>
            <div className="mt-[18px] flex h-[180px] items-end gap-3.5">
              {[70, 45, 90, 60, 100, 75, 110, 50].map((h, i) => (
                <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                  <div className="w-full" style={{ height: h }}>
                    <Block className="h-full" />
                  </div>
                  <span className="text-[13px]">
                    <Txt n={3} />
                  </span>
                </div>
              ))}
            </div>
          </section>
          <section className="panel flex min-w-0 flex-[1_1_320px] flex-col gap-3 p-[22px]" style={glow(PINK)}>
            <h2 className="font-display text-base tracking-[3px] text-pink">CLAUDE.AI // RAPPORT</h2>
            <p className="leading-[1.45]">
              <Txt n={116} />
            </p>
            <ul className="flex flex-col gap-1">
              {times(6, (i) => (
                <li key={i}>
                  <Txt n={48} />
                </li>
              ))}
            </ul>
            <Ghost className="mt-auto text-[17px]">LIRE LE RAPPORT ›</Ghost>
          </section>
        </div>

        <section className="panel-plain flex flex-wrap items-center gap-5 px-[22px] py-[18px]">
          <h2 className="font-display text-[15px] tracking-[2px]">
            <Txt n={22} />
          </h2>
          <div>
            <Txt n={14} />
          </div>
          <Block className="h-2.5 flex-[1_1_240px]" />
          <div className="font-bold">
            <Txt n={16} />
          </div>
        </section>

        <section className="panel-plain p-[22px]">
          <h2 className="mb-3.5 font-display text-base tracking-[3px] text-cyan">SÉANCES // CETTE SEMAINE</h2>
          <div className="pt-[35px]">
            {times(2, (i) => (
              <div key={i} className="flex h-[51px] items-center border-t border-line-soft px-2">
                <Block className="h-3.5 w-full" />
              </div>
            ))}
          </div>
        </section>
      </Loading>
    </main>
  );
}
