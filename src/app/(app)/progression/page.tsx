import type { Metadata } from "next";
import { Suspense, type CSSProperties } from "react";
import Link from "next/link";
import { Block, Loading, times, Txt } from "@/components/skeleton";
import { TrendChart } from "@/components/trend-chart";
import { addDays, dayAsDate } from "@/lib/dates";
import { formatClock, formatDuration, formatKm, formatPace } from "@/lib/format";
import { getProgressPage, type ProgressPage as ProgressData } from "@/lib/progress";
import type { MonthTotals, RoadWeek, TrendPoint } from "@/lib/training/progress";
import { sessionSize } from "@/lib/training/labels";
import { ZONES_DAYS } from "@/lib/zones";
import { Stats, StatsSkeleton } from "./stats";

export const metadata: Metadata = { title: "Progression" };

const glow = (color: string) => ({ "--glow": color }) as CSSProperties;
const fmt = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" });
  return (ymd: string) => f.format(dayAsDate(ymd)).replace(/^1 /, "1er ");
};
const longDate = fmt({ day: "numeric", month: "long" });
const shortDate = fmt({ day: "numeric", month: "short" });
const monthName = fmt({ month: "long" });

export default function ProgressPage({ searchParams }: PageProps<"/progression">) {
  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-x-4">
        <h1 className="glitch font-display text-[40px] tracking-[2px] text-white">LEVEL_UP</h1>
        <a href="#stats" className="inline-flex min-h-11 items-center font-bold">
          Voir mes stats ↓
        </a>
      </div>
      <Suspense fallback={<ProgressSkeleton />}>
        <Progress />
      </Suspense>
      <section id="stats" aria-label="Stats" className="mt-4 flex scroll-mt-4 flex-col gap-6">
        <Suspense fallback={<StatsSkeleton />}>
          <Stats searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}

async function Progress() {
  const data = await getProgressPage();
  return (
    <>
      <Road data={data} />
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <Estimates estimates={data.estimates} trend={data.trend} />
        <div className="flex min-w-0 flex-col gap-5">
          <Months months={data.months} />
          <Vo2max points={data.vo2max} />
        </div>
      </div>
    </>
  );
}

const TITLE = "font-display text-[15px] tracking-[3px]";

function Road({ data }: { data: ProgressData }) {
  const { goal, longest, road, today } = data;
  if (!goal) {
    return (
      <section className="panel p-[18px] sm:p-[22px]">
        <h2 className={`${TITLE} text-cyan`}>EN ROUTE // VERS LA COURSE</h2>
        <p className="mt-3">
          Choisis ta course principale dans l’écran <Link href="/courses">Courses</Link> pour suivre ta progression vers elle.
        </p>
      </section>
    );
  }
  const pct = longest ? Math.min(100, Math.round((longest.distanceM / goal.distanceM) * 100)) : 0;
  const peak = road.reduce<RoadWeek | null>((a, w) => (w.plannedS !== null && w.plannedS > (a?.plannedS ?? 0) ? w : a), null);
  const scale = Math.max(goal.distanceM, ...road.map((w) => Math.max(w.plannedM, w.doneM)));

  return (
    <section className="panel flex flex-col gap-4 p-[18px] sm:p-[22px]">
      <div>
        <h2 className={`${TITLE} text-cyan`}>EN ROUTE // VERS LA COURSE</h2>
        <p className="mt-1.5 [overflow-wrap:anywhere] text-ink-soft">
          {goal.name} · {formatKm(goal.distanceM)} le {longDate(goal.date)}
        </p>
      </div>
      <div>
        <p className="flex flex-wrap items-baseline gap-x-3">
          <span className="font-display text-[34px] leading-none font-extrabold">{pct} %</span>
          <span className="text-ink-soft">de la distance déjà courue en une fois</span>
        </p>
        <div
          role="progressbar"
          aria-label="Plus longue sortie récente par rapport à la course"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="mt-3 h-2.5 border border-line bg-grid"
        >
          <div className="h-full bg-cyan shadow-[0_0_10px_var(--color-cyan)]" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 leading-snug">
          {longest ? (
            <>
              Ta plus longue sortie des {ZONES_DAYS} derniers jours :{" "}
              <Link href={`/seance/${longest.id}`}>
                {formatKm(longest.distanceM)} le {longDate(longest.date)}
              </Link>
              .
            </>
          ) : (
            `Aucune sortie sur les ${ZONES_DAYS} derniers jours.`
          )}
        </p>
      </div>

      {road.length > 0 ? (
        <div className="border-t border-line pt-4">
          <h3 className="font-bold">La plus longue séance de chaque semaine</h3>
          <p className="text-[15px] text-ink-soft">Longueur des barres : les kilomètres, estimés à ta vitesse habituelle.</p>
          <RoadLegend weeks={road} />
          <ol className="mt-3 flex flex-col gap-1.5">
            {road.map((w) => (
              <RoadRow key={w.start} week={w} scale={scale} today={today} />
            ))}
          </ol>
          {peak && peak.plannedM < goal.distanceM && (
            <p className="mt-3 leading-snug text-ink-soft">
              À l’entraînement, ton plan monte jusqu’à {formatDuration(peak.plannedS ?? 0)}, soit environ {formatKm(peak.plannedM)}. C’est normal de ne pas courir toute la distance avant
              la course : les derniers kilomètres se font le jour J, avec des jambes reposées.
            </p>
          )}
        </div>
      ) : (
        <p className="border-t border-line pt-4">
          Crée ton plan dans l’écran <Link href="/plan">Plan</Link> pour voir les distances à venir.
        </p>
      )}
    </section>
  );
}

const ROAD_COLOR: Record<RoadWeek["kind"], string> = {
  entrainement: "var(--color-cyan)",
  course: "var(--color-violet-light)",
  objectif: "var(--color-yellow)",
};

function RoadLegend({ weeks }: { weeks: RoadWeek[] }) {
  return (
    <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-block h-3 w-5 bg-cyan" /> Couru
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-block h-3 w-5 border border-dashed border-cyan bg-cyan/10" /> Prévu
      </li>
      {weeks.some((w) => w.kind === "course") && (
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-3 w-5 border border-dashed border-violet-light bg-violet-light/20" /> Course
        </li>
      )}
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-block h-3 w-5 border border-dashed border-yellow bg-yellow/20" /> Objectif
      </li>
    </ul>
  );
}

function RoadRow({ week: w, scale, today }: { week: RoadWeek; scale: number; today: string }) {
  const color = ROAD_COLOR[w.kind];
  const current = today >= w.start && today < addDays(w.start, 7);
  const width = (m: number) => `${(m / scale) * 100}%`;
  return (
    <li className="grid grid-cols-[60px_1fr_100px] items-center gap-2 sm:grid-cols-[84px_1fr_120px]" aria-current={current ? "date" : undefined}>
      <span className={`text-sm whitespace-nowrap ${current ? "font-bold text-pink" : "text-ink-soft"}`}>{shortDate(w.start)}</span>
      <span className="relative block h-5" aria-hidden="true">
        {w.plannedM > 0 && (
          <span
            className="absolute inset-y-0 left-0 border border-dashed"
            style={{ width: width(w.plannedM), borderColor: color, background: `color-mix(in srgb, ${color} 14%, transparent)` }}
          />
        )}
        {w.doneM > 0 && <span className="absolute inset-y-[4px] left-0" style={{ width: width(w.doneM), background: color }} />}
        {w.race && (
          <span className="absolute inset-y-0 left-1.5 hidden items-center text-xs font-bold whitespace-nowrap sm:flex">{w.race}</span>
        )}
      </span>
      <span className="text-right text-sm font-bold whitespace-nowrap">
        {w.doneM > 0 && `${w.plannedS === null ? formatKm(w.doneM) : formatDuration(w.doneS)} / `}
        {w.plannedM > 0 ? sessionSize(w.plannedS, w.plannedM) : "repos"}
        {w.race && <span className="sr-only"> ({w.race})</span>}
      </span>
    </li>
  );
}

function Estimates({ estimates, trend }: { estimates: ProgressData["estimates"]; trend: TrendPoint[] }) {
  const known = estimates.some((e) => e.time);
  const best = trend.reduce<TrendPoint | null>((a, p) => (!a || p.value < a.value ? p : a), null);
  const [first, last] = [trend[0], trend[trend.length - 1]];
  return (
    <section className="panel flex min-w-0 flex-col gap-4 p-[18px] sm:p-[22px]" style={glow("var(--color-pink)")}>
      <div>
        <h2 className={`${TITLE} text-pink`}>TEMPS // ESTIMÉS</h2>
        <p className="mt-1.5 leading-snug text-ink-soft">
          Ce que tu pourrais faire aujourd’hui, d’après tes efforts soutenus des {ZONES_DAYS} derniers jours.
        </p>
      </div>
      {known ? (
        <dl className="flex flex-col">
          {estimates.map((e) => (
            <div key={e.label} className="flex flex-wrap items-baseline justify-between gap-x-3 border-t border-line py-2.5 first:border-t-0">
              <dt className="text-lg font-bold">{e.label}</dt>
              <dd className="text-lg font-bold">
                {!e.time
                  ? "—"
                  : formatDuration(e.time.from) === formatDuration(e.time.to)
                    ? formatDuration(e.time.from)
                    : `${formatDuration(e.time.from)} à ${formatDuration(e.time.to)}`}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>Il faut une course ou un effort soutenu de 4,5 km ou plus sur cette période.</p>
      )}
      {trend.length > 1 && best && (
        <div className="flex flex-col gap-2 border-t border-line pt-4">
          <h3 className="font-bold">Ton 10 km estimé, effort après effort</h3>
          <TrendChart points={trend} color="var(--color-pink)" unit="temps" label="10 km estimé" />
          <p className="leading-snug">
            De {formatClock(first.value)} le {longDate(first.date)} à <strong>{formatClock(best.value)}</strong> le{" "}
            {longDate(best.date)}, ta meilleure estimation
            {best.date !== last.date ? `. La dernière : ${formatClock(last.value)} le ${longDate(last.date)}.` : "."}
          </p>
          <p className="text-[15px] leading-snug text-ink-soft">
            Plus haut = plus rapide. Une estimation n’a de sens que si tu t’es donné à fond : une sortie plus tranquille
            fait baisser la courbe sans que tu aies régressé.
          </p>
        </div>
      )}
    </section>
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
      <h2 className={`${TITLE} text-green`}>CE MOIS // CONTRE LE PRÉCÉDENT</h2>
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

function Vo2max({ points }: { points: TrendPoint[] }) {
  const last = points[points.length - 1];
  const low = points.reduce<TrendPoint | null>((a, p) => (!a || p.value < a.value ? p : a), null);
  return (
    <section className="panel flex min-w-0 flex-col gap-3 p-[18px] sm:p-[22px]" style={glow("var(--color-violet-light)")}>
      <h2 className={`${TITLE} text-violet-light`}>VO2MAX // TON MOTEUR</h2>
      {!last || !low ? (
        <p>Ta montre n’a pas encore donné d’estimation.</p>
      ) : (
        <>
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="font-display text-[34px] leading-none font-extrabold">{last.value}</span>
            <span className="text-ink-soft">le {longDate(last.date)}</span>
          </p>
          <TrendChart points={points} color="var(--color-violet-light)" unit="nombre" label="VO2max estimé" />
          <p className="leading-snug">
            Première mesure : {points[0].value} le {longDate(points[0].date)}. Au plus bas : {low.value} le {longDate(low.date)}.
            {last.value > low.value && ` Tu as repris ${last.value - low.value} point${last.value - low.value > 1 ? "s" : ""} depuis.`}
          </p>
          <p className="text-[15px] leading-snug text-ink-soft">
            C’est la quantité d’oxygène que ton corps peut utiliser à l’effort : plus elle est haute, plus tu cours vite
            longtemps. Ta montre l’estime ; un écart d’un point ne veut rien dire, regarde la tendance sur plusieurs mois.
          </p>
        </>
      )}
    </section>
  );
}

function ProgressSkeleton() {
  const panel = "panel flex min-w-0 flex-col p-[18px] sm:p-[22px]";
  return (
    <Loading label="Chargement de la progression">
      <section className={`${panel} gap-4`}>
        <div>
          <h2 className={`${TITLE} text-cyan`}>EN ROUTE // VERS LA COURSE</h2>
          <p className="mt-1.5">
            <Txt n={38} />
          </p>
        </div>
        <div>
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="font-display text-[34px] leading-none font-extrabold">
              <Txt n={4} />
            </span>
            <span className="text-ink-soft">de la distance déjà courue en une fois</span>
          </p>
          <Block className="mt-3 h-2.5" />
          <p className="mt-2 leading-snug">
            <Txt n={70} />
          </p>
        </div>
        <div className="border-t border-line pt-4">
          <h3 className="font-bold">La plus longue séance de chaque semaine</h3>
          <p className="text-[15px] text-ink-soft">Longueur des barres : les kilomètres, estimés à ta vitesse habituelle.</p>
          <p className="mt-1.5 text-sm">
            <Txt n={34} />
          </p>
          <div className="mt-3 flex flex-col gap-1.5">
            {times(14, (i) => (
              <div key={i} className="grid grid-cols-[60px_1fr_100px] items-center gap-2 text-sm sm:grid-cols-[84px_1fr_120px]">
                <Txt n={7} />
                <div style={{ width: `${30 + i * 4}%` }}>
                  <Block className="h-5" />
                </div>
                <span className="text-right">
                  <Txt n={9} />
                </span>
              </div>
            ))}
          </div>
          <p className="mt-3 leading-snug">
            <Txt n={210} />
          </p>
        </div>
      </section>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <section className={`${panel} gap-4`} style={glow("var(--color-pink)")}>
          <div>
            <h2 className={`${TITLE} text-pink`}>TEMPS // ESTIMÉS</h2>
            <p className="mt-1.5 leading-snug text-ink-soft">
              Ce que tu pourrais faire aujourd’hui, d’après tes efforts soutenus des {ZONES_DAYS} derniers jours.
            </p>
          </div>
          <div className="flex flex-col">
            {["5 km", "10 km", "Semi"].map((label) => (
              <p key={label} className="flex justify-between gap-x-3 border-t border-line py-2.5 text-lg font-bold first:border-t-0">
                {label}
                <Txt n={17} />
              </p>
            ))}
          </div>
          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <h3 className="font-bold">Ton 10 km estimé, effort après effort</h3>
            <Block className="h-[190px]" />
            <p className="leading-snug">
              <Txt n={130} />
            </p>
            <p className="text-[15px] leading-snug">
              <Txt n={160} />
            </p>
          </div>
        </section>
        <div className="flex min-w-0 flex-col gap-5">
          <section className={`${panel} gap-3`} style={glow("var(--color-green)")}>
            <h2 className={`${TITLE} text-green`}>CE MOIS // CONTRE LE PRÉCÉDENT</h2>
            <p className="text-right text-sm">
              <Txt n={40} />
            </p>
            <div>
              {["Distance", "Séances", "Temps couru", "Allure"].map((label, i) => (
                <div key={label} className="flex justify-between gap-3 border-t border-line py-2.5 font-semibold">
                  {label}
                  <span className="text-right">
                    <Txt n={20} />
                    {i < 3 && (
                      <span className="block text-sm">
                        <Txt n={7} />
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
            <p className="text-[15px] leading-snug">
              <Txt n={200} />
            </p>
          </section>
          <section className={`${panel} gap-3`} style={glow("var(--color-violet-light)")}>
            <h2 className={`${TITLE} text-violet-light`}>VO2MAX // TON MOTEUR</h2>
            <p className="text-[34px] leading-none">
              <Txt n={7} />
            </p>
            <Block className="h-[190px]" />
            <p className="leading-snug">
              <Txt n={120} />
            </p>
            <p className="text-[15px] leading-snug">
              <Txt n={230} />
            </p>
          </section>
        </div>
      </div>
    </Loading>
  );
}
