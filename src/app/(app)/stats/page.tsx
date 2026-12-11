import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { LoadChart } from "@/components/load-chart";
import { Block, Ghost, Loading, times, Txt } from "@/components/skeleton";
import { formatDuration, formatKm, formatPace } from "@/lib/format";
import { getStats, PERIODS, type HeatCell, type PeriodKey, type StatsData } from "@/lib/stats";

export const metadata: Metadata = { title: "Stats" };

const WEEKDAYS = ["", "LUNDI", "MARDI", "MERCREDI", "JEUDI", "VENDREDI", "SAMEDI", "DIMANCHE"];
const HEAT = [
  { min: 0, color: "var(--color-grid)", label: "repos" },
  { min: 1, color: "color-mix(in srgb, var(--color-cyan) 33%, transparent)", label: "moins de 5 km" },
  { min: 5000, color: "color-mix(in srgb, var(--color-cyan) 67%, transparent)", label: "5 à 8 km" },
  { min: 8000, color: "var(--color-cyan)", label: "8 à 12 km" },
  { min: 12000, color: "var(--color-pink)", label: "12 km et plus" },
];
const dayFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default function StatsPage({ searchParams }: PageProps<"/stats">) {
  return (
    <main className="flex flex-col gap-6">
      <Suspense fallback={<StatsSkeleton />}>
        <Stats searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Stats({ searchParams }: { searchParams: PageProps<"/stats">["searchParams"] }) {
  const { periode } = await searchParams;
  const period: PeriodKey = typeof periode === "string" && periode in PERIODS ? (periode as PeriodKey) : "6m";
  const data = await getStats(period);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="glitch font-display text-[40px] tracking-[2px] text-white">DATA_LAB</h1>
        <nav aria-label="Période" className="flex gap-2">
          {(Object.keys(PERIODS) as PeriodKey[]).map((k) => {
            const on = k === period;
            return (
              <Link
                key={k}
                href={k === "6m" ? "/stats" : `/stats?periode=${k}`}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-11 items-center border px-3.5 text-sm font-bold tracking-[2px] no-underline ${
                  on ? "border-cyan bg-cyan text-night hover:text-night" : "border-line text-ink hover:border-cyan hover:text-ink"
                }`}
              >
                {PERIODS[k].label}
              </Link>
            );
          })}
        </nav>
      </div>

      <Heatmap data={data} />

      <div className="flex flex-wrap gap-5">
        <section className="panel min-w-0 flex-[1_1_440px] p-5" style={{ ["--glow" as string]: "var(--color-cyan)" }}>
          <h2 className="font-display text-[15px] tracking-[3px] text-cyan">FORME vs FATIGUE</h2>
          <LoadChart points={data.load} />
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <Legend color="var(--color-cyan)">Forme (charge moyenne 6 sem.)</Legend>
            <Legend color="var(--color-pink)">Fatigue (7 jours)</Legend>
            <Legend color="var(--color-yellow)" dashed>
              Fraîcheur (forme − fatigue)
            </Legend>
          </ul>
          <p className="mt-2 text-xs text-ink-soft">
            Charge de chaque séance : {data.loadFromGarmin ? "Training Load Garmin" : "Training Load Garmin, ou estimée d’après la durée quand Garmin ne la fournit pas"}.
            Fraîcheur négative = fatigue accumulée.
          </p>
        </section>

        <Endurance data={data} />
      </div>

      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fit,minmax(170px,1fr))] border border-line bg-panel/80 px-5 py-[18px]">
        <Total label="Total">{formatKm(data.totals.distanceM).toUpperCase()}</Total>
        <Total label="Temps de course">{formatDuration(data.totals.durationS).toUpperCase()}</Total>
        <Total label="Jour favori">{data.totals.favoriteDay ? WEEKDAYS[data.totals.favoriteDay] : "—"}</Total>
        <Total label="Temps en zone 2">
          {data.totals.zone2Pct !== null ? `${Math.round(data.totals.zone2Pct)} %` : "—"}
        </Total>
      </dl>
    </>
  );
}

function Heatmap({ data }: { data: StatsData }) {
  const level = (c: HeatCell) => (c.runs === 0 ? 0 : HEAT.findLastIndex((h) => c.distanceM >= h.min));
  return (
    <section className="border border-line bg-panel/80 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2.5">
        <h2 className="font-display text-[15px] tracking-[3px] text-cyan">COMMIT GRAPH // JOURS DE COURSE</h2>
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
    </section>
  );
}

function Endurance({ data }: { data: StatsData }) {
  const months = data.endurance;
  const paces = months.map((m) => m.paceSPerKm);
  const slow = Math.max(...paces);
  const fast = Math.min(...paces);
  const first = months[0];
  const last = months[months.length - 1];
  // Efficacité = mètres parcourus par battement de cœur : compare l'allure à effort cardiaque égal.
  const eff = (m: (typeof months)[number]) => (m.avgHr ? 60000 / m.paceSPerKm / m.avgHr : null);
  const e0 = first ? eff(first) : null;
  const e1 = last ? eff(last) : null;
  const effDelta = months.length >= 2 && e0 && e1 ? Math.round((e1 / e0 - 1) * 100) : null;

  return (
    <section className="panel min-w-0 flex-[1_1_440px] p-5" style={{ ["--glow" as string]: "var(--color-pink)" }}>
      <h2 className="font-display text-[15px] tracking-[3px] text-pink">ALLURE EN ENDURANCE</h2>
      {months.length === 0 ? (
        <p className="mt-3 text-ink-soft">Aucun footing sur la période.</p>
      ) : (
        <>
          {effDelta !== null && e0 && e1 && (
            <div className="mt-2">
              <div className="flex flex-wrap items-baseline gap-x-2.5">
                <span className="font-display text-[28px] font-extrabold">
                  {effDelta > 0 ? "+" : effDelta < 0 ? "−" : "±"}
                  {Math.abs(effDelta)} %
                </span>
                <span className="text-ink-soft">
                  d’efficacité entre {first.label.toLowerCase()} et {last.label.toLowerCase()}
                </span>
              </div>
              <p className="text-sm text-ink-soft">
                Mètres parcourus par battement de cœur : {e0.toFixed(2).replace(".", ",")} →{" "}
                {e1.toFixed(2).replace(".", ",")}. L’allure seule ne suffit pas : plus vite avec une FC plus haute
                n’est pas un progrès.
              </p>
            </div>
          )}
          <table className="mt-3 w-full border-separate border-spacing-y-1.5 text-[15px]">
            <caption className="sr-only">Allure moyenne des footings par mois</caption>
            <thead className="sr-only">
              <tr>
                <th>Mois</th>
                <th>Allure</th>
                <th>FC moyenne</th>
              </tr>
            </thead>
            <tbody>
              {months.map((m, i) => {
                const pct = slow === fast ? 70 : 35 + ((slow - m.paceSPerKm) / (slow - fast)) * 65;
                const isLast = i === months.length - 1;
                return (
                  <tr key={m.month} title={`${m.runs} footing${m.runs > 1 ? "s" : ""}`}>
                    <th scope="row" className="w-12 text-left font-normal text-ink-soft">
                      {m.label}
                    </th>
                    <td className="px-2.5" aria-hidden="true">
                      <span className="block h-3 bg-grid">
                        <span
                          className="block h-full rounded-r-[4px]"
                          style={{ width: `${pct}%`, background: isLast ? "var(--color-pink)" : "var(--color-cyan)" }}
                        />
                      </span>
                    </td>
                    <td className="w-14 text-right font-bold">{formatPace(m.paceSPerKm)}</td>
                    <td className="w-16 text-right text-sm text-ink-soft">{m.avgHr ? `${m.avgHr} bpm` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-ink-soft">Barre plus longue = plus rapide. Footings uniquement, allure min/km.</p>
        </>
      )}
    </section>
  );
}

function Legend({ color, dashed, children }: { color: string; dashed?: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-1.5">
      <span
        className="inline-block h-[3px] w-3.5"
        style={{
          background: dashed ? `repeating-linear-gradient(90deg, ${color} 0 4px, transparent 4px 6px)` : color,
        }}
      />
      {children}
    </li>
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

function StatsSkeleton() {
  return (
    <Loading label="Chargement des stats">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="glitch font-display text-[40px] tracking-[2px] text-white">DATA_LAB</h1>
        <div className="flex gap-2">
          {Object.values(PERIODS).map((p) => (
            <Ghost key={p.label} className="px-3.5">
              {p.label}
            </Ghost>
          ))}
        </div>
      </div>

      <section className="border border-line bg-panel/80 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2.5">
          <h2 className="font-display text-[15px] tracking-[3px] text-cyan">COMMIT GRAPH // JOURS DE COURSE</h2>
          <span className="text-[15px]">
            <Txt n={26} />
          </span>
        </div>
        <div className="mt-3.5 ml-[14px] overflow-hidden pb-3">
          <div className="grid w-max grid-flow-col grid-rows-[repeat(7,14px)] auto-cols-[14px] gap-1">
            {times(26 * 7, (i) => (
              <Block key={i} className="size-3.5" />
            ))}
          </div>
        </div>
        <p className="mt-0.5 text-[13px]">
          <Txt n={58} />
        </p>
      </section>

      <div className="flex flex-wrap gap-5">
        <section className="panel min-w-0 flex-[1_1_440px] p-5" style={{ ["--glow" as string]: "var(--color-cyan)" }}>
          <h2 className="font-display text-[15px] tracking-[3px] text-cyan">FORME vs FATIGUE</h2>
          <Block className="mt-3 h-[200px]" />
          <p className="mt-2 text-sm">
            <Txt n={90} />
          </p>
          <p className="mt-2 text-xs">
            <Txt n={110} />
          </p>
        </section>
        <section className="panel min-w-0 flex-[1_1_440px] p-5" style={{ ["--glow" as string]: "var(--color-pink)" }}>
          <h2 className="font-display text-[15px] tracking-[3px] text-pink">ALLURE EN ENDURANCE</h2>
          <p className="mt-2 font-display text-[28px] font-extrabold">
            <Txt n={5} />
          </p>
          <p className="text-sm">
            <Txt n={160} />
          </p>
          <div className="mt-3 flex flex-col gap-1.5 text-[15px]">
            {times(6, (i) => (
              <div key={i} className="flex items-center gap-2.5">
                <span className="w-12">
                  <Txt n={4} />
                </span>
                <Block className="h-3 flex-1" />
                <span className="w-[120px] text-right">
                  <Txt n={13} />
                </span>
              </div>
            ))}
          </div>
          <p className="mt-3.5 text-xs text-ink-soft">Barre plus longue = plus rapide. Footings uniquement, allure min/km.</p>
        </section>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fit,minmax(170px,1fr))] border border-line bg-panel/80 px-5 py-[18px]">
        {["Total", "Temps de course", "Jour favori", "Temps en zone 2"].map((label) => (
          <div key={label}>
            <p className="text-[13px] tracking-[2px] text-ink-soft uppercase">{label}</p>
            <p className="font-display text-[19px] font-extrabold sm:text-[22px]">
              <Txt n={7} />
            </p>
          </div>
        ))}
      </div>
    </Loading>
  );
}
