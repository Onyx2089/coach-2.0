import Link from "next/link";
import { TrendChart } from "@/components/trend-chart";
import { addDays } from "@/lib/dates";
import { formatClock, formatDuration, formatKm } from "@/lib/format";
import type { ProgressPage as ProgressData } from "@/lib/progress";
import type { RoadWeek, TrendPoint } from "@/lib/training/progress";
import { sessionSize } from "@/lib/training/labels";
import { ZONES_DAYS } from "@/lib/zones";
import { glow, longDate, shortDate, TITLE } from "./shared";

/** Part de la distance de la course déjà courue en une fois (%), ou null sans course. */
export const roadPct = ({ goal, longest }: ProgressData) =>
  goal && (longest ? Math.min(100, Math.round((longest.distanceM / goal.distanceM) * 100)) : 0);

export function Goal({ data }: { data: ProgressData }) {
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
      <Road data={data} />
      <Estimates estimates={data.estimates} trend={data.trend} />
    </div>
  );
}

function Road({ data }: { data: ProgressData }) {
  const { goal, longest, road, today } = data;
  if (!goal) {
    return (
      <section className="panel p-[18px] sm:p-[22px]">
        <h3 className={`${TITLE} text-cyan`}>EN ROUTE // VERS LA COURSE</h3>
        <p className="mt-3">
          Choisis ta course principale dans l’écran <Link href="/courses">Courses</Link> pour suivre ta progression vers elle.
        </p>
      </section>
    );
  }
  const pct = roadPct(data) ?? 0;
  const peak = road.reduce<RoadWeek | null>((a, w) => (w.plannedS !== null && w.plannedS > (a?.plannedS ?? 0) ? w : a), null);
  const scale = Math.max(goal.distanceM, ...road.map((w) => Math.max(w.plannedM, w.doneM)));

  return (
    <section className="panel flex min-w-0 flex-col gap-4 p-[18px] sm:p-[22px]">
      <div>
        <h3 className={`${TITLE} text-cyan`}>EN ROUTE // VERS LA COURSE</h3>
        <p className="mt-1.5 [overflow-wrap:anywhere] text-ink-soft">
          {goal.name} · {formatKm(goal.distanceM)} le {longDate(goal.date)}
        </p>
      </div>
      <div>
        <div
          role="progressbar"
          aria-label="Plus longue sortie récente par rapport à la course"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2.5 border border-line bg-grid"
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
              , sur {formatKm(goal.distanceM)}.
            </>
          ) : (
            `Aucune sortie sur les ${ZONES_DAYS} derniers jours.`
          )}
        </p>
      </div>

      {road.length > 0 ? (
        <div className="border-t border-line pt-4">
          <h4 className="font-bold">La plus longue séance de chaque semaine</h4>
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
        <h3 className={`${TITLE} text-pink`}>TEMPS // ESTIMÉS</h3>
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
          <h4 className="font-bold">Ton 10 km estimé, effort après effort</h4>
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
