import type { Metadata } from "next";
import { Suspense } from "react";
import { Block, Loading, times, Txt } from "@/components/skeleton";
import { getProgressPage } from "@/lib/progress";
import { getStats, PERIODS, type PeriodKey } from "@/lib/stats";
import { ZONES_DAYS } from "@/lib/zones";
import { Fitness } from "./forme";
import { Goal, roadPct } from "./objectif";
import { Consistency } from "./regularite";
import { glow, monthName, PANEL, TITLE } from "./shared";
import { ProgressTabs } from "./tabs";
import { VIEWS } from "./views";

export const metadata: Metadata = { title: "Progression" };

export default function ProgressPage({ searchParams }: PageProps<"/progression">) {
  return (
    <main className="flex flex-col gap-6">
      <h1 className="glitch font-display text-[40px] tracking-[2px] text-white">LEVEL_UP</h1>
      <Suspense fallback={<ProgressSkeleton />}>
        <Progress searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Progress({ searchParams }: { searchParams: PageProps<"/progression">["searchParams"] }) {
  const { vue, periode } = await searchParams;
  const period: PeriodKey = typeof periode === "string" && Object.hasOwn(PERIODS, periode) ? (periode as PeriodKey) : "6m";
  const [data, stats] = await Promise.all([getProgressPage(), getStats(period)]);

  const pct = roadPct(data);
  const vo2max = data.vo2max.at(-1);
  const { runs, from } = data.months.current;
  return (
    <ProgressTabs
      initial={VIEWS.find((v) => v.key === vue)?.key ?? "objectif"}
      figures={{
        objectif: pct === null ? { value: "—", caption: "pas encore de course" } : { value: `${pct} %`, caption: "de la distance déjà courue" },
        forme: { value: vo2max ? String(vo2max.value) : "—", caption: "de VO2max" },
        regularite: { value: String(runs), caption: `séance${runs > 1 ? "s" : ""} en ${monthName(from)}` },
      }}
      periods={(Object.keys(PERIODS) as PeriodKey[]).map((key) => ({ key, label: PERIODS[key].label, current: key === period }))}
      panels={{
        objectif: <Goal data={data} />,
        forme: <Fitness stats={stats} vo2max={data.vo2max} />,
        regularite: <Consistency stats={stats} months={data.months} />,
      }}
    />
  );
}

/** L'onglet demandé n'est pas encore connu : on montre le premier. */
function ProgressSkeleton() {
  const [first] = VIEWS;
  return (
    <Loading label="Chargement de la progression">
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {VIEWS.map((v) => (
          <div key={v.key} className="flex min-w-0 flex-col gap-1.5 border border-t-[3px] border-line bg-panel/80 p-2.5 sm:p-4">
            <span className="text-[13px] font-bold text-ink-soft uppercase sm:text-sm sm:tracking-[2px]">{v.label}</span>
            <span className="font-display text-[22px] leading-none font-extrabold sm:text-[34px]">
              <Txt n={3} />
            </span>
            <span className="text-[13px] leading-tight sm:text-base">
              <Txt n={18} />
            </span>
          </div>
        ))}
      </div>
      <div>
        <div className="mb-4 flex min-h-11 items-center">
          <h2 className="text-xl font-bold">{first.question}</h2>
        </div>
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
          <section className={`${PANEL} gap-4`}>
            <div>
              <h3 className={`${TITLE} text-cyan`}>EN ROUTE // VERS LA COURSE</h3>
              <p className="mt-1.5">
                <Txt n={38} />
              </p>
            </div>
            <div>
              <Block className="h-2.5" />
              <p className="mt-2 leading-snug">
                <Txt n={70} />
              </p>
            </div>
            <div className="border-t border-line pt-4">
              <h4 className="font-bold">La plus longue séance de chaque semaine</h4>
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
          <section className={`${PANEL} gap-4`} style={glow("var(--color-pink)")}>
            <div>
              <h3 className={`${TITLE} text-pink`}>TEMPS // ESTIMÉS</h3>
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
              <h4 className="font-bold">Ton 10 km estimé, effort après effort</h4>
              <Block className="h-[190px]" />
              <p className="leading-snug">
                <Txt n={130} />
              </p>
              <p className="text-[15px] leading-snug">
                <Txt n={160} />
              </p>
            </div>
          </section>
        </div>
      </div>
    </Loading>
  );
}
