import type { CSSProperties } from "react";
import Link from "next/link";
import {
  formatDay,
  formatDuration,
  formatDurationCompact,
  formatKm,
  formatPace,
} from "@/lib/format";
import { sampleDashboard, type RunType } from "@/lib/sample-dashboard";

const CYAN = "var(--color-cyan)";
const PINK = "var(--color-pink)";

const RUN_TYPES: Record<RunType, { label: string; color: string }> = {
  footing: { label: "Footing", color: CYAN },
  fractionne: { label: "Fractionné", color: PINK },
  sortie_longue: { label: "Sortie longue", color: "var(--color-yellow)" },
  course: { label: "Course", color: "var(--color-violet)" },
  autre: { label: "Autre", color: "var(--color-ink-soft)" },
};

const glow = (color: string) => ({ "--glow": color }) as CSSProperties;

const shortDate = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "Europe/Paris",
});
const syncDate = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});

const signed = (n: number, unit: string) =>
  `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}${unit}`;

export default function DashboardPage() {
  const data = sampleDashboard;
  const { kpis, goal } = data;

  const kpiCards = [
    {
      label: "Distance",
      value: formatKm(kpis.distanceM).toUpperCase(),
      delta: signed(kpis.distanceDeltaPct, " %"),
      color: CYAN,
    },
    {
      label: "Séances",
      value: `${kpis.sessionsDone} / ${kpis.sessionsPlanned}`,
      delta: kpis.sessionsDone >= kpis.sessionsPlanned ? "Objectif OK" : "En cours",
      color: CYAN,
    },
    {
      label: "Temps",
      value: formatDurationCompact(kpis.durationS),
      delta: signed(Math.round(kpis.durationDeltaS / 60), " min"),
      color: PINK,
    },
    {
      label: "Allure",
      value: formatPace(kpis.avgPaceSPerKm),
      delta: signed(kpis.paceDeltaSPerKm, " s/km"),
      color: PINK,
    },
  ];

  const maxKm = Math.max(35, ...data.volume.map((w) => w.km));
  const progress = Math.round((goal.currentWeek / goal.totalWeeks) * 100);

  return (
    <main className="flex flex-col gap-6">
      {/* En-tête de page */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold tracking-[3px] text-cyan uppercase">
            Semaine {data.week.number} · {shortDate.format(data.week.start).replace("/", ".")} →{" "}
            {shortDate.format(data.week.end).replace("/", ".")}
            {data.isSample && " · Données d'exemple"}
          </p>
          <h1 className="glitch mt-1 font-display text-[44px] tracking-[2px] text-white">
            RUN_LOG
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 text-sm tracking-[1px] text-ink-soft uppercase">
            <span
              aria-hidden
              className={`size-2 rounded-full ${
                data.garmin.connected
                  ? "bg-green shadow-[0_0_8px_var(--color-green)]"
                  : "bg-pink shadow-[0_0_8px_var(--color-pink)]"
              }`}
            />
            Garmin link · sync {syncDate.format(data.garmin.lastSyncAt).replace("/", ".").replace(" ", " à ")}
          </span>
          <button
            type="button"
            className="min-h-11 cursor-pointer border border-cyan bg-transparent px-[18px] text-[15px] font-bold tracking-[2px] text-cyan transition-colors hover:bg-cyan/10"
          >
            SYNCHRONISER
          </button>
        </div>
      </div>

      {/* KPI */}
      <section
        aria-label="Chiffres clés"
        className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4"
      >
        {kpiCards.map((k) => (
          <div
            key={k.label}
            className="border bg-panel/80 p-[18px]"
            style={{
              borderColor: k.color,
              boxShadow: `0 0 14px color-mix(in srgb, ${k.color} 27%, transparent)`,
            }}
          >
            <div className="text-sm tracking-[2px] text-ink-soft uppercase">{k.label}</div>
            <div className="mt-1.5 font-display text-[30px] font-extrabold text-white">
              {k.value}
            </div>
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
              .map((w) => `${w.label} ${w.km} km`)
              .join(", ")}`}
            className="mt-[18px] flex h-[180px] items-end gap-3.5"
          >
            {data.volume.map((w, i) => {
              const current = i === data.volume.length - 1;
              const color = current ? PINK : CYAN;
              return (
                <div
                  key={w.label}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                >
                  <span className="text-sm text-ink-soft">{Math.round(w.km)}</span>
                  <div
                    className="w-full"
                    style={{
                      height: `${Math.round((w.km / maxKm) * 120)}px`,
                      background: color,
                      boxShadow: `0 0 12px ${current ? color : "color-mix(in srgb, var(--color-cyan) 53%, transparent)"}`,
                      opacity: current ? 1 : 0.75,
                    }}
                  />
                  <span className="text-[13px] text-ink-soft">{w.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Résumé du rapport Claude */}
        <section
          className="panel flex min-w-0 flex-[1_1_320px] flex-col gap-3 p-[22px]"
          style={glow(PINK)}
        >
          <h2 className="font-display text-base tracking-[3px] text-pink">CLAUDE.AI // RAPPORT</h2>
          <p className="leading-[1.45]">{data.report.summary}</p>
          <ul className="flex flex-col gap-1">
            {data.report.strengths.map((s) => (
              <li key={s}>
                <span aria-hidden className="font-bold text-cyan">
                  +{" "}
                </span>
                <span className="sr-only">Point fort : </span>
                {s}
              </li>
            ))}
            {data.report.watchouts.map((s) => (
              <li key={s}>
                <span aria-hidden className="font-bold text-pink">
                  !{" "}
                </span>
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
        </section>
      </div>

      {/* Objectif */}
      <section className="panel-plain flex flex-wrap items-center gap-5 px-[22px] py-[18px]">
        <h2 className="font-display text-[15px] tracking-[2px] text-cyan uppercase">
          Mission : {goal.race}
        </h2>
        <div className="text-ink-soft">
          {goal.raceDate
            ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(goal.raceDate)
            : "[DATE]"}{" "}
          · {goal.targetTimeS ? formatDuration(goal.targetTimeS) : "[TEMPS VISÉ]"}
        </div>
        <div
          role="progressbar"
          aria-label="Avancement du plan"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2.5 flex-[1_1_240px] border border-line bg-grid"
        >
          <div
            className="h-full bg-pink shadow-[0_0_10px_var(--color-pink)]"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="font-bold">
          {progress} % · SEM. {goal.currentWeek}/{goal.totalWeeks}
        </div>
      </section>

      {/* Séances de la semaine */}
      <section className="panel-plain p-[22px]">
        <h2 className="mb-3.5 font-display text-base tracking-[3px] text-cyan">
          SÉANCES // CETTE SEMAINE
        </h2>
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
                  <tr key={r.startedAt.toISOString()} className="border-t border-line-soft">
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
                    <td className="px-2 py-3">{formatPace(r.avgPaceSPerKm)} /km</td>
                    <td className="px-2 py-3">{r.avgHr} bpm</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
