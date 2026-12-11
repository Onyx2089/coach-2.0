import { LoadChart } from "@/components/load-chart";
import { TrendChart } from "@/components/trend-chart";
import { formatPace } from "@/lib/format";
import type { StatsData } from "@/lib/stats";
import type { TrendPoint } from "@/lib/training/progress";
import { glow, longDate, PANEL, TITLE } from "./shared";

export function Fitness({ stats, vo2max }: { stats: StatsData; vo2max: TrendPoint[] }) {
  const start = stats.heatmap[0].ymd;
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
      <Vo2max points={vo2max.filter((p) => p.date >= start)} />
      <Endurance data={stats} />
      <div className="min-w-0 lg:col-span-2">
        <Load data={stats} />
      </div>
    </div>
  );
}

function Load({ data }: { data: StatsData }) {
  return (
    <section className={PANEL}>
      <h3 className={`${TITLE} mb-3 text-cyan`}>FORME vs FATIGUE</h3>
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

function Vo2max({ points }: { points: TrendPoint[] }) {
  const [first, last] = [points[0], points[points.length - 1]];
  const low = points.reduce<TrendPoint | null>((a, p) => (!a || p.value < a.value ? p : a), null);
  return (
    <section className="panel flex min-w-0 flex-col gap-3 p-[18px] sm:p-[22px]" style={glow("var(--color-violet-light)")}>
      <h3 className={`${TITLE} text-violet-light`}>VO2MAX // TON MOTEUR</h3>
      {!last || !low ? (
        <p>Ta montre n’a donné aucune estimation sur la période.</p>
      ) : (
        <>
          <TrendChart points={points} color="var(--color-violet-light)" unit="nombre" label="VO2max estimé" />
          <p className="leading-snug">
            {first !== last && `De ${first.value} le ${longDate(first.date)} à `}
            <strong>{last.value}</strong> le {longDate(last.date)}.
            {low.value < Math.min(first.value, last.value) && ` Au plus bas : ${low.value} le ${longDate(low.date)}.`}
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
    <section className={PANEL} style={glow("var(--color-pink)")}>
      <h3 className={`${TITLE} text-pink`}>ALLURE EN ENDURANCE</h3>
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
