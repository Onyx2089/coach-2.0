import { formatDuration, formatKm, formatPace } from "@/lib/format";
import type { ProgressPage as ProgressData } from "@/lib/progress";
import type { HeatCell, StatsData } from "@/lib/stats";
import type { MonthTotals } from "@/lib/training/progress";
import { glow, longDate, monthName, PANEL, TITLE } from "./shared";

const WEEKDAYS = ["", "LUNDI", "MARDI", "MERCREDI", "JEUDI", "VENDREDI", "SAMEDI", "DIMANCHE"];
const HEAT = [
  { min: 0, color: "var(--color-grid)", label: "repos" },
  { min: 1, color: "color-mix(in srgb, var(--color-cyan) 33%, transparent)", label: "moins de 5 km" },
  { min: 5000, color: "color-mix(in srgb, var(--color-cyan) 67%, transparent)", label: "5 à 8 km" },
  { min: 8000, color: "var(--color-cyan)", label: "8 à 12 km" },
  { min: 12000, color: "var(--color-pink)", label: "12 km et plus" },
];
const dayFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export function Consistency({ stats, months }: { stats: StatsData; months: ProgressData["months"] }) {
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
      <Heatmap data={stats} />
      <Months months={months} />
    </div>
  );
}

function Heatmap({ data }: { data: StatsData }) {
  const level = (c: HeatCell) => (c.runs === 0 ? 0 : HEAT.findLastIndex((h) => c.distanceM >= h.min));
  return (
    <section className={PANEL}>
      <div className="flex flex-wrap items-baseline justify-between gap-2.5">
        <h3 className={`${TITLE} text-cyan`}>COMMIT GRAPH // JOURS DE COURSE</h3>
        <span className="text-[15px] text-ink-soft">
          {data.runCount} sortie{data.runCount > 1 ? "s" : ""} sur {data.weeks} semaines
        </span>
      </div>
      <div className="mt-3.5 flex gap-2">
        <div className="grid shrink-0 grid-rows-[repeat(7,14px)] gap-1 text-[10px] leading-[14px] text-ink-soft" aria-hidden="true">
          {["L", "", "M", "", "V", "", "D"].map((d, i) => (
            <span key={i}>{d}</span>
          ))}
        </div>
        {/* Sens inversé : si le calendrier dépasse, il s'ouvre sur les semaines récentes. */}
        <div className="flex min-w-0 flex-1 flex-row-reverse overflow-x-auto pb-3">
          <ul
            aria-label={`Jours de course sur ${data.weeks} semaines`}
            className="mr-auto grid w-max shrink-0 grid-flow-col grid-rows-[repeat(7,14px)] auto-cols-[14px] gap-1"
          >
            {data.heatmap.map((c) => {
              const lvl = level(c);
              const date = dayFmt.format(new Date(`${c.ymd}T12:00:00Z`));
              const text = c.runs ? `${date} : ${formatKm(c.distanceM)}${c.runs > 1 ? ` (${c.runs} sorties)` : ""}` : `${date} : repos`;
              return (
                <li
                  key={c.ymd}
                  title={c.future ? undefined : text}
                  aria-label={c.future ? undefined : text}
                  aria-hidden={c.future || undefined}
                  className="size-3.5"
                  style={{
                    background: c.future ? "transparent" : HEAT[lvl].color,
                    boxShadow: lvl === 4 ? "0 0 6px var(--color-pink)" : undefined,
                  }}
                />
              );
            })}
          </ul>
        </div>
      </div>
      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13px] text-ink-soft">
        MOINS
        {HEAT.map((h) => (
          <span key={h.label} title={h.label} className="size-3.5" style={{ background: h.color }} />
        ))}
        PLUS
        <span className="sm:ml-2">(rose : 12 km et plus dans la journée)</span>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4">
        <Total label="Total">{formatKm(data.totals.distanceM).toUpperCase()}</Total>
        <Total label="Temps de course">{formatDuration(data.totals.durationS).toUpperCase()}</Total>
        <Total label="Jour favori">{data.totals.favoriteDay ? WEEKDAYS[data.totals.favoriteDay] : "—"}</Total>
        <Total label="Temps en zone 2">
          {data.totals.zone2Pct !== null ? `${Math.round(data.totals.zone2Pct)} %` : "—"}
        </Total>
      </dl>
    </section>
  );
}

function Total({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[13px] tracking-[2px] text-ink-soft uppercase">{label}</dt>
      <dd className="font-display text-[19px] font-extrabold sm:text-[22px]">{children}</dd>
    </div>
  );
}

function Months({ months }: { months: ProgressData["months"] }) {
  const { current, previous, previousFull } = months;
  const diff = (a: number, b: number, show: (v: number) => string) =>
    Math.abs(a - b) < 1e-6 ? "=" : `${a > b ? "+" : "−"} ${show(Math.abs(a - b))}`;
  const pace = (t: MonthTotals) => (t.paceSPerKm ? `${formatPace(t.paceSPerKm)} /km` : "—");
  const rows = [
    { label: "Distance", now: formatKm(current.distanceM), before: formatKm(previous.distanceM), gap: diff(current.distanceM, previous.distanceM, formatKm) },
    { label: "Séances", now: String(current.runs), before: String(previous.runs), gap: diff(current.runs, previous.runs, String) },
    { label: "Temps couru", now: formatDuration(current.durationS), before: formatDuration(previous.durationS), gap: diff(current.durationS, previous.durationS, formatDuration) },
    { label: "Allure", now: pace(current), before: pace(previous), gap: null },
  ];
  const period = (p: { from: string; to: string }) => (p.from === p.to ? longDate(p.from) : `1er → ${longDate(p.to)}`);

  return (
    <section className="panel flex min-w-0 flex-col gap-3 p-[18px] sm:p-[22px]" style={glow("var(--color-green)")}>
      <h3 className={`${TITLE} text-green`}>CE MOIS // CONTRE LE PRÉCÉDENT</h3>
      <table className="w-full text-left">
        <caption className="sr-only">
          {period(current)} comparé à {period(previous)}
        </caption>
        <thead>
          <tr className="align-bottom text-sm text-ink-soft">
            <td />
            <th scope="col" className="pb-1.5 pl-2 text-right font-semibold">
              {period(current)}
            </th>
            <th scope="col" className="pb-1.5 pl-2 text-right font-semibold">
              {period(previous)}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-line align-top">
              <th scope="row" className="py-2.5 font-semibold">
                {r.label}
              </th>
              <td className="py-2.5 pl-2 text-right font-bold">
                {r.now}
                {r.gap && <span className="block text-sm font-semibold text-green">{r.gap}</span>}
              </td>
              <td className="py-2.5 pl-2 text-right text-ink-soft">{r.before}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-[15px] leading-snug text-ink-soft">
        Les deux mois sont arrêtés au même jour. Sur tout le mois de {monthName(previous.from)}, tu as couru{" "}
        {formatKm(previousFull.distanceM)} en {previousFull.runs} séance{previousFull.runs > 1 ? "s" : ""}. Une allure plus
        lente n’est pas un recul si tu as fait plus de footings.
      </p>
    </section>
  );
}
