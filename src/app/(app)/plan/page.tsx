import type { Metadata } from "next";
import { Fragment, Suspense, type CSSProperties } from "react";
import Link from "next/link";
import { Adjustment } from "@/components/adjustment";
import { OwnerOnly } from "@/components/owner-only";
import { Block, Loading, times, Txt } from "@/components/skeleton";
import { addDays, dayAsDate } from "@/lib/dates";
import { formatDuration, formatKm, formatPace } from "@/lib/format";
import { getPlanPage, getTests, type PlanPage as PlanData, type PlanSession, type PlanView, type PlanWeek } from "@/lib/plan";
import { sessionDay, sessionName, sessionSize } from "@/lib/training/labels";
import { getZones, sessionTarget } from "@/lib/zones";
import { easyWarning } from "@/lib/training/analysis";
import { cycleName, isTest } from "@/lib/training/cycle";
import { PlanForm } from "./plan-form";

export const metadata: Metadata = { title: "Plan" };

const DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const DEFAULT_DAYS = [2, 4, 7];
const longDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
const fullDay = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const monthYear = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const dayMonth = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const glow = (color: string) => ({ "--glow": color }) as CSSProperties;

const capital = (t: string) => t[0].toUpperCase() + t.slice(1);
const dayNumber = (ymd: string) => Number(ymd.slice(8));
const daysUntil = (from: string, to: string) =>
  Math.round((dayAsDate(to).getTime() - dayAsDate(from).getTime()) / 86400000);

/** « 14 → 20 déc. », ou « 28 déc. → 3 janv. » à cheval sur deux mois. */
function weekRange(start: string) {
  const end = addDays(start, 6);
  const from = start.slice(0, 7) === end.slice(0, 7) ? String(dayNumber(start)) : dayMonth.format(dayAsDate(start));
  return `${from} → ${dayMonth.format(dayAsDate(end))}`;
}

/** « aujourd’hui », « demain », « dans 5 jours », « il y a 3 jours ». */
function relativeDay(today: string, ymd: string) {
  const n = daysUntil(today, ymd);
  if (n === 0) return "aujourd’hui";
  if (n === 1) return "demain";
  if (n === -1) return "hier";
  return n > 0 ? `dans ${n} jours` : `il y a ${-n} jours`;
}

/** Semaines du plan, puis celles de récupération. */
const allWeeks = (plan: PlanView) => [...plan.weeks, ...plan.recovery];
const isCurrent = (w: PlanWeek, today: string) => today >= w.start && today < addDays(w.start, 7);

type Search = { s?: string | string[] };

export default function PlanPage({ searchParams }: PageProps<"/plan">) {
  return (
    <main className="flex flex-col gap-6">
      <Suspense fallback={<PlanSkeleton />}>
        <Plan searchParams={searchParams as Promise<Search>} />
      </Suspense>
    </main>
  );
}

async function Plan({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const data = await getPlanPage();
  const { goal, plan, nextRace, goalChanged, kind, over, start } = data;
  // Plan construit pour une course supprimée depuis.
  const orphan = plan !== null && !plan.aim && !over && kind === "progression" && (plan.mainRace?.date ?? "") >= plan.today;
  const wanted = Number(typeof sp.s === "string" ? sp.s : NaN);
  const wantedSession = plan && allWeeks(plan).flatMap((w) => w.sessions).find((s) => s.id === wanted);
  const selected = wantedSession ?? plan?.next ?? null;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          {plan?.aim && (
            <p className="text-sm font-semibold tracking-[3px] text-cyan uppercase">{cycleName(plan.aim)}</p>
          )}
          {goal && (!plan?.aim || goal.raceDate >= plan.today) && (
            <p className="text-sm font-semibold tracking-[3px] text-cyan uppercase">
              Objectif : {goal.race} · {longDate.format(dayAsDate(goal.raceDate))}
              {goal.targetTimeS ? ` · ${formatDuration(goal.targetTimeS)}` : ""}
            </p>
          )}
          <h1 className="glitch mt-1 font-display text-[40px] tracking-[2px] text-white">
            {plan ? `PLAN_${plan.weeks.length}S` : "PLAN"}
          </h1>
          {plan && <TodayLine plan={plan} race={nextRace} />}
        </div>
        {plan && <Legend />}
      </div>

      {!plan ? (
        <OwnerOnly fallback={<NoPlan />}>
          <Create data={data} over={false} />
        </OwnerOnly>
      ) : (
        <>
          {!over && (goalChanged || orphan) && (
            <OwnerOnly>
              <p role="status" className="border-l-[3px] border-yellow bg-yellow/[0.07] px-4 py-3">
                {orphan
                  ? "La course de ce plan n’est plus ta course principale. Tu peux le remplacer plus bas par un plan de progression."
                  : plan.aim
                    ? start
                      ? `${goal!.race} est ta course principale : passe à un plan de course plus bas.`
                      : `${goal!.race} est trop proche pour un plan de course : garde ton plan de progression.`
                    : "Ta course principale a changé depuis la création du plan. Refais le plan plus bas pour l’aligner sur elle."}
              </p>
            </OwnerOnly>
          )}
          {over && (
            <OwnerOnly>
              <Create data={data} over />
            </OwnerOnly>
          )}
          <div className="flex flex-wrap items-start gap-5">
            <div className="min-w-0 flex-[999_1_640px]">
              <Grid plan={plan} selectedId={selected?.id} />
              <Agenda plan={plan} selectedId={selected?.id} />
            </div>
            <aside className="flex min-w-0 flex-[1_1_280px] flex-col gap-4 max-lg:order-first">
              {selected && <SessionDetail session={selected} isNext={selected.id === plan.next?.id} today={plan.today} />}
              {plan.adjustment && (
                <OwnerOnly>
                  <Adjustment {...plan.adjustment} cycle={plan.aim !== null} />
                </OwnerOnly>
              )}
              <Progress plan={plan} />
              {plan.aim && (
                <Suspense fallback={null}>
                  <Tests plan={plan} />
                </Suspense>
              )}
            </aside>
          </div>
          {!over && data.afterRecovery && (
            <OwnerOnly>
              <p className="panel-plain px-[22px] py-4">
                Après ta récupération, tu pourras créer un plan de progression, à partir du{" "}
                {longDate.format(dayAsDate(data.afterRecovery))}. Il sera proposé ici la semaine d’avant.
              </p>
            </OwnerOnly>
          )}
          {start && !over && !data.afterRecovery && (
            <OwnerOnly>
              <details className="panel-plain px-[22px] py-3">
                <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold tracking-[2px] text-ink-soft hover:text-ink">
                  {goalChanged && plan.aim ? "PASSER AU PLAN DE COURSE" : `CHANGER MES JOURS${kind === "progression" ? ", MON BUT" : ""} OU REFAIRE LE PLAN`}
                </summary>
                <p className="mt-2 mb-4 text-ink-soft">
                  Un nouveau plan remplace celui-ci et repart de ta forme actuelle. Les séances déjà passées cette
                  semaine sont gardées, et tes courses Garmin restent intactes.
                </p>
                <PlanForm
                  days={plan.days}
                  longDay={plan.longDay}
                  raceDate={kind === "course" ? goal!.raceDate : null}
                  aim={plan.aim ?? "endurance"}
                  start={start}
                  replaces
                  outdated={goalChanged || orphan}
                />
              </details>
            </OwnerOnly>
          )}
        </>
      )}
    </>
  );
}

function TodayLine({ plan, race }: { plan: PlanView; race: PlanData["nextRace"] }) {
  return (
    <p className="mt-2 text-lg">
      <strong>{capital(fullDay.format(dayAsDate(plan.today)))}</strong>
      <span className="text-ink-soft">
        {plan.currentWeek ? ` · semaine ${plan.currentWeek} sur ${plan.weeks.length}` : ""}
        {plan.recovery.some((w) => isCurrent(w, plan.today)) ? " · récupération" : ""}
      </span>
      {race && (
        <span className="block">
          <span className="text-ink-soft">Prochaine course : </span>
          <strong>{race.name}</strong>
          <span className="text-ink-soft">
            {" "}
            ({race.main ? "principale" : "secondaire"}) {relativeDay(plan.today, race.date)}
          </span>
        </span>
      )}
    </p>
  );
}

function Legend() {
  const items = [
    { label: "Footing", cls: "bg-cyan-light" },
    { label: "Sortie longue", cls: "bg-orange-light" },
    { label: "Fractionné", cls: "bg-pink-light" },
    { label: "Course principale", cls: "bg-yellow shadow-[0_0_8px_var(--color-yellow)]" },
    { label: "Course secondaire", cls: "bg-violet-light shadow-[0_0_8px_var(--color-violet)]" },
    { label: "Prévu", cls: "border border-dashed border-ink-soft" },
    { label: "Fait ✓", cls: "border border-ink-soft bg-ink-soft/40" },
    { label: "Manqué", cls: "bg-pink" },
  ];
  return (
    <ul className="flex max-w-[620px] flex-wrap gap-x-4 gap-y-1.5 text-sm tracking-[1px] uppercase">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={`inline-block size-3 ${i.cls}`} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

function NoPlan() {
  return <p className="panel-plain p-6">Pas encore de plan d’entraînement.</p>;
}

function Create({ data, over }: { data: PlanData; over: boolean }) {
  const { goal, plan, start, kind, afterRecovery, racePlanFrom } = data;
  const race = kind === "course" ? goal : null;
  if (!start) {
    return (
      <p className="panel-plain p-6">
        {race ? (
          <>
            {race.race} est trop proche pour construire un plan : il faut au moins 3 semaines. Tu peux changer
            l’objectif dans <Link href="/courses">Courses</Link>.
          </>
        ) : (
          "Récupère d’abord de ta course : ton prochain plan viendra ensuite."
        )}
      </p>
    );
  }
  return (
    <section className="panel flex max-w-[860px] flex-col gap-4 p-6">
      <h2 className="font-display text-base tracking-[3px] text-cyan">{over ? "PROCHAIN // PLAN" : "CRÉER // MON PLAN"}</h2>
      {race ? (
        <p>
          Le plan va de la date de ton choix jusqu’à la course, en 14 semaines au plus, puis ajoute ta récupération.
          Les durées partent de tes sorties récentes, puis montent doucement, avec une semaine allégée toutes les 4
          semaines.
        </p>
      ) : (
        <>
          <p>
            {racePlanFrom
              ? `${goal!.race} est encore loin : son plan pourra commencer le ${longDate.format(dayAsDate(racePlanFrom))}. D’ici là, progresse avec un cycle de 8 semaines.`
              : "Pas de course principale à venir : progresse avec un cycle de 8 semaines."}{" "}
            Un test de 5 km au début et à la fin te montre tes progrès.
          </p>
          {afterRecovery && <p>Il commence après ta récupération, à partir du {longDate.format(dayAsDate(afterRecovery))}.</p>}
          {!racePlanFrom && (
            <p className="text-ink-soft">
              Tu prépares une course ? Choisis d’abord ta course principale dans <Link href="/courses">Courses</Link>.
            </p>
          )}
        </>
      )}
      <p className="text-ink-soft">
        Trois jours par semaine suffisent. Laisse si possible un jour de repos entre deux séances.
      </p>
      <PlanForm
        days={plan?.days.length ? plan.days : DEFAULT_DAYS}
        longDay={plan?.longDay ?? 7}
        raceDate={race?.raceDate ?? null}
        aim={plan?.aim ?? (plan?.mainRace ? "vitesse" : "endurance")}
        start={start}
      />
      <p className="text-sm text-ink-soft">
        Ce plan est une base générale, pas un avis médical. En cas de douleur ou de doute, vois un médecin avant de
        continuer.
      </p>
    </section>
  );
}

/** Temps des tests de 5 km d'un plan de progression. */
async function Tests({ plan }: { plan: PlanView }) {
  const tests = await getTests(plan);
  const [first, last] = [tests[0], tests.length > 1 ? tests.at(-1)! : null];
  const gain = first?.timeS && last?.timeS ? first.timeS - last.timeS : null;
  return (
    <section className="panel-plain flex flex-col gap-2 p-[18px]">
      <h2 className="text-[13px] tracking-[2px] text-ink-soft">TESTS DE 5 KM</h2>
      {tests.length === 0 && <p className="leading-snug">Ton premier test servira de point de départ. Celui de la dernière semaine montrera tes progrès.</p>}
      {tests.map((t) => (
        <p key={t.runId} className="flex flex-wrap items-center justify-between gap-x-3">
          <Link href={`/seance/${t.runId}`} className="inline-flex min-h-11 items-center">
            Semaine {t.week}
          </Link>
          {t.timeS ? (
            <strong className="font-display text-lg">{formatDuration(t.timeS)}</strong>
          ) : (
            <span className="text-ink-soft">moins de 5 km, ou détail pas encore reçu</span>
          )}
        </p>
      ))}
      {gain !== null && (
        <p className="border-t border-line pt-2 leading-snug">
          {gain > 0 ? (
            <>
              <strong className="text-green">{formatDuration(gain)} de mieux</strong> sur 5 km : le travail a payé.
            </>
          ) : (
            "Pas plus rapide cette fois. La fatigue, la chaleur ou le vent comptent aussi : ce n’est pas forcément un recul."
          )}
        </p>
      )}
    </section>
  );
}

const SHORT: Record<PlanSession["type"], string> = {
  footing: "Foot",
  fractionne: "Frac",
  sortie_longue: "Long",
  course: "Course",
  autre: "Autre",
};
/** « 45 min » pour un entraînement, « 10,0 km » pour une course. */
const size = (s: PlanSession) => sessionSize(s.targetDurationS, s.targetDistanceM);
const STATE_LABEL = { fait: "faite", prevu: "prévue", attente: "en attente de synchro", manque: "manquée" };

/** Teintes douces, de la même famille que les types de séance de l'Historique. */
const TYPE_COLOR: Record<PlanSession["type"], string> = {
  footing: "var(--color-cyan-light)",
  sortie_longue: "var(--color-orange-light)",
  fractionne: "var(--color-pink-light)",
  course: "var(--color-yellow)",
  autre: "var(--color-ink-soft)",
};
const typeColor = (s: PlanSession) => ({ "--type": TYPE_COLOR[s.type] }) as CSSProperties;

/** Les courses et les séances manquées ont un fond plein ; les autres, la teinte de leur type. */
const isFilled = (s: PlanSession) => s.state === "manque" || s.race !== null || s.type === "course";

function cellClass(s: PlanSession) {
  if (s.state === "manque") return "bg-pink text-night hover:text-night";
  if (s.race) return "bg-violet-light text-night shadow-[0_0_12px_var(--color-violet)] hover:text-night";
  if (s.type === "course") return "bg-yellow text-night shadow-[0_0_12px_var(--color-yellow)] hover:text-night";
  const base = "border border-(--type) text-ink hover:text-ink";
  if (s.state === "fait") return `${base} bg-(--type)/30 shadow-[0_0_10px_color-mix(in_srgb,var(--type)_35%,transparent)]`;
  return `${base} border-dashed bg-(--type)/10 hover:bg-(--type)/20`;
}

/** Semaines regroupées par mois (celui de leur lundi). */
function byMonth(weeks: PlanWeek[]) {
  const groups: { month: string; weeks: PlanWeek[] }[] = [];
  for (const w of weeks) {
    const month = monthYear.format(dayAsDate(w.start));
    if (groups.at(-1)?.month !== month) groups.push({ month, weeks: [] });
    groups.at(-1)!.weeks.push(w);
  }
  return groups;
}

/** Temps prévu, ou couru / prévu pour une semaine commencée. */
function WeekTime({ week, today }: { week: PlanWeek; today: string }) {
  if (week.start > today) return <span className="whitespace-nowrap">{week.plannedS > 0 ? formatDuration(week.plannedS) : "repos"}</span>;
  return (
    <>
      <span className="whitespace-nowrap text-cyan">{formatDuration(week.doneS)}</span>{" "}
      <span className="whitespace-nowrap text-ink-soft">/ {formatDuration(week.plannedS)}</span>
    </>
  );
}

/** Calendrier en grille : écrans larges. */
function Grid({ plan, selectedId }: { plan: PlanView; selectedId?: number }) {
  return (
    <section aria-label="Calendrier du plan" className="overflow-x-auto border border-line bg-panel/80 p-[18px] max-md:hidden">
      <table className="w-full min-w-[700px] table-fixed border-separate border-spacing-1.5">
        <thead>
          <tr className="text-[13px] tracking-[2px] text-ink-soft uppercase">
            <th scope="col" className="w-[112px] text-left">
              Semaine
            </th>
            {DAYS.map((d) => (
              <th key={d} scope="col" className="text-left">
                {d}
              </th>
            ))}
            <th scope="col" className="w-[88px] text-right">
              Temps
            </th>
          </tr>
        </thead>
        <tbody>
          {byMonth(allWeeks(plan)).map((g) => (
            <Fragment key={g.month}>
              <tr>
                <th
                  scope="rowgroup"
                  colSpan={9}
                  className="border-b border-line pt-3 pb-1 text-left font-display text-sm tracking-[3px] text-cyan uppercase"
                >
                  {g.month}
                </th>
              </tr>
              {g.weeks.map((w) => {
                const current = isCurrent(w, plan.today);
                return (
                  <tr
                    key={w.number}
                    aria-current={current ? "date" : undefined}
                    className={current ? "outline outline-pink [box-shadow:0_0_14px_color-mix(in_srgb,var(--color-pink)_40%,transparent)]" : ""}
                  >
                    <th scope="row" className="pl-1 text-left leading-tight">
                      <span className="block text-[15px] font-bold whitespace-nowrap">{weekRange(w.start)}</span>
                      <span className={`block text-[13px] font-semibold ${current ? "text-pink" : "text-ink-soft"}`}>
                        {current ? "Cette semaine" : w.number > plan.weeks.length ? "Récupération" : `Semaine ${w.number}`}
                      </span>
                    </th>
                    {DAYS.map((d, i) => (
                      <DayCell
                        key={d}
                        date={addDays(w.start, i)}
                        today={plan.today}
                        session={w.sessions.find((x) => x.day === i + 1)}
                        selectedId={selectedId}
                      />
                    ))}
                    <td className="pr-1 text-right font-display text-[13px]">
                      <WeekTime week={w} today={plan.today} />
                    </td>
                  </tr>
                );
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function DayCell({ date, today, session: s, selectedId }: { date: string; today: string; session?: PlanSession; selectedId?: number }) {
  const isToday = date === today;
  const n = dayNumber(date);
  // Le 1er du mois porte le nom du mois : les semaines à cheval restent lisibles.
  const label = isToday ? `Auj. ${n}` : n === 1 ? dayMonth.format(dayAsDate(date)).replace(/^1(er)?/, "1er") : String(n);
  const ring = isToday ? "outline-2 outline-offset-1 outline-pink" : "";
  const dateCls = "absolute top-0.5 left-1 text-xs font-bold tracking-normal normal-case";

  return (
    <td className="p-0">
      {s ? (
        <Link
          href={`/plan?s=${s.id}`}
          scroll={false}
          aria-current={s.id === selectedId ? "true" : undefined}
          aria-label={`${fullDay.format(dayAsDate(date))} : ${sessionName(s)} ${size(s)}, ${STATE_LABEL[s.state]}`}
          className={`relative flex min-h-[72px] flex-col items-center justify-end pb-1.5 text-[13px] leading-tight font-bold tracking-[1px] uppercase no-underline ${cellClass(s)} ${
            s.id === selectedId ? "outline-2 outline-offset-2 outline-white" : ring
          }`}
          style={typeColor(s)}
        >
          <span className={dateCls}>{label}</span>
          {s.state === "fait" && (
            <span aria-hidden="true" className="absolute top-0.5 right-1.5 text-xs">
              ✓
            </span>
          )}
          <span className={isFilled(s) ? "" : "text-(--type)"}>{s.eve ? "Veille" : isTest(s.description) ? "Test" : SHORT[s.type]}</span>
          <span className="normal-case">{size(s)}</span>
          {s.targetDurationS !== null && s.state !== "manque" && (
            <span className="text-xs font-medium tracking-normal normal-case opacity-75">~{formatKm(s.targetDistanceM)}</span>
          )}
        </Link>
      ) : (
        <span className={`relative block min-h-[72px] border border-grid ${ring}`}>
          <span className={`${dateCls} ${isToday ? "text-pink" : "text-ink-soft/70"}`}>{label}</span>
          <span className="sr-only"> repos</span>
        </span>
      )}
    </td>
  );
}

/** Même calendrier en liste : téléphones. */
function Agenda({ plan, selectedId }: { plan: PlanView; selectedId?: number }) {
  const focus = allWeeks(plan).find((w) => isCurrent(w, plan.today))?.number ?? 1;
  return (
    <section aria-label="Séances par semaine" className="flex flex-col gap-2 md:hidden">
      {byMonth(allWeeks(plan)).map((g) => (
        <Fragment key={g.month}>
          <h2 className="mt-3 font-display text-sm tracking-[3px] text-cyan uppercase first:mt-0">{g.month}</h2>
          {g.weeks.map((w) => {
            const current = isCurrent(w, plan.today);
            return (
              <details
                key={w.number}
                open={w.number === focus || w.number === focus + 1 || w.sessions.some((s) => s.id === selectedId)}
                className={`group border bg-panel/80 px-3.5 ${current ? "border-pink" : "border-line"}`}
              >
                <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3">
                  <span className="font-bold">
                    <span aria-hidden="true" className="mr-2 inline-block text-cyan transition-transform group-open:rotate-90">
                      ›
                    </span>
                    {weekRange(w.start)}
                    <span className={`ml-2 text-sm font-semibold ${current ? "text-pink" : "text-ink-soft"}`}>
                      {current ? "cette semaine" : w.number > plan.weeks.length ? "récupération" : `sem. ${w.number}`}
                    </span>
                  </span>
                  <span className="shrink-0 font-display text-[13px]">
                    <WeekTime week={w} today={plan.today} />
                  </span>
                </summary>
                {w.sessions.length === 0 && <p className="pb-3.5 text-ink-soft">Repos : ne cours pas cette semaine.</p>}
                <ul className="flex flex-col gap-2 pb-3.5 empty:hidden">
                  {w.sessions.map((s) => (
                    <li key={s.id}>
                      <Link
                        href={`/plan?s=${s.id}`}
                        aria-current={s.id === selectedId ? "true" : undefined}
                        className={`flex min-h-12 items-center justify-between gap-3 px-3 py-2 font-bold no-underline ${cellClass(s)} ${
                          s.id === selectedId ? "outline-2 outline-white" : ""
                        }`}
                        style={typeColor(s)}
                      >
                        <span>
                          {capital(fullDay.format(dayAsDate(s.date)))}
                          <span className={`block text-sm font-semibold ${isFilled(s) ? "" : "text-(--type)"}`}>
                            {sessionName(s)}
                            {s.state === "prevu" ? "" : ` · ${STATE_LABEL[s.state]}${s.state === "fait" ? " ✓" : ""}`}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          {size(s)}
                          {s.targetDurationS !== null && s.state !== "manque" && (
                            <span className="block text-sm font-medium opacity-75">~{formatKm(s.targetDistanceM)}</span>
                          )}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </Fragment>
      ))}
    </section>
  );
}

/** Fréquence et allure à viser, d'après l'écran Zones. */
async function SessionTarget({ session }: { session: PlanSession }) {
  const target = sessionTarget(await getZones(), session);
  if (!target) return null;
  return (
    <p className="border-t border-line pt-3">
      <span className="text-ink-soft">À viser : </span>
      <strong>{target.bpm ?? target.pace}</strong>
      {target.bpm && target.pace && <span className="text-ink-soft">, en général {target.pace}</span>}
      <Link href="/zones" className="mt-1 flex min-h-11 items-center">
        Comprendre mes zones ›
      </Link>
    </p>
  );
}

/** Séance facile courue trop vite : simple remarque juste au-dessus de la limite, alerte au-delà. */
async function IntensityNote({ run }: { run: NonNullable<PlanSession["run"]> }) {
  if (run.easyPct === null || run.hardPct === null) return null;
  const warning = easyWarning({ easyPct: run.easyPct, hardPct: run.hardPct, avgHr: run.avgHr }, (await getZones()).limits);
  if (!warning) return null;
  const color = warning.tone === "alerte" ? "border-pink bg-pink/[0.07]" : "border-yellow bg-yellow/[0.07]";
  return <p className={`border-l-[3px] px-3 py-2 ${color}`}>{warning.text}</p>;
}

function SessionDetail({ session: s, isNext, today }: { session: PlanSession; isNext: boolean; today: string }) {
  const color = s.state === "manque" ? "var(--color-pink)" : s.race ? "var(--color-violet-light)" : TYPE_COLOR[s.type];
  const easy = s.type === "footing" || s.type === "sortie_longue";
  const title = s.date === today && s.state === "prevu" ? "SÉANCE DU JOUR" : isNext ? "PROCHAINE SÉANCE" : "SÉANCE CHOISIE";

  return (
    <section className="panel flex flex-col gap-3 p-[18px]" style={glow(color)}>
      <div>
        <h2 className="text-[13px] font-semibold tracking-[2px] text-ink-soft">{title}</h2>
        <p className="mt-1 text-xl font-bold">
          {capital(fullDay.format(dayAsDate(s.date)))}
          <span className="text-base font-semibold text-ink-soft"> · {relativeDay(today, s.date)}</span>
        </p>
        <p className="text-lg font-bold" style={{ color }}>
          {sessionName(s)} {size(s)}
        </p>
        {s.targetDurationS !== null && s.state === "prevu" && (
          <p className="leading-snug text-ink-soft">
            À ta vitesse habituelle, tu ferais environ {formatKm(s.targetDistanceM)}. C’est une idée, pas un objectif :
            seul le temps compte.
          </p>
        )}
      </div>
      {s.description && <p className="leading-snug">{s.description}</p>}
      {s.state === "prevu" && s.type !== "course" && (
        <Suspense fallback={<TargetSkeleton />}>
          <SessionTarget session={s} />
        </Suspense>
      )}

      {s.run && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <p>
            <strong className="text-cyan">Faite : </strong>
            {formatDuration(s.run.durationS)}, {formatKm(s.run.distanceM)}
            {s.run.distanceM > 0 && ` (${formatPace(s.run.durationS / (s.run.distanceM / 1000))} /km)`}
            {s.run.date !== s.date && `, ${sessionDay(s.run.date).toLowerCase()}`}
          </p>
          {easy && (
            <Suspense fallback={null}>
              <IntensityNote run={s.run} />
            </Suspense>
          )}
          <Link
            href={`/seance/${s.run.id}`}
            className="flex min-h-11 items-center justify-center border border-cyan text-sm font-bold tracking-[2px] text-cyan no-underline hover:bg-cyan/10 hover:text-cyan"
          >
            VOIR LA SÉANCE ›
          </Link>
        </div>
      )}
      {s.state === "attente" && (
        <p className="text-ink-soft">
          Garmin n’a pas encore été synchronisé depuis cette journée.
          <OwnerOnly>
            {" "}
            Si tu as couru, utilise le bouton Synchroniser du <Link href="/">Dashboard</Link>.
          </OwnerOnly>
        </p>
      )}
      {s.state === "manque" && (
        <p className="text-ink-soft">
          Pas de course trouvée. Ne cherche pas à la rattraper en doublant : reprends à la prochaine séance.
        </p>
      )}
    </section>
  );
}

function Progress({ plan }: { plan: PlanView }) {
  const total = plan.weeks.length;
  const last = plan.weeks[total - 1];
  const finished = plan.currentWeek === null && plan.today > last.start;
  const n = finished ? total : (plan.currentWeek ?? 0);
  const week = plan.weeks.find((w) => w.number === plan.currentWeek);
  const doneText = (count: number) => `${count} séance${count > 1 ? "s" : ""} faite${count > 1 ? "s" : ""}`;
  return (
    <section className="panel-plain p-[18px]">
      <h2 className="text-[13px] tracking-[2px] text-ink-soft">PROGRESSION</h2>
      <p className="mt-1 font-display text-[32px] font-extrabold">
        {n} / {total}
      </p>
      <div
        role="progressbar"
        aria-label="Semaines du plan"
        aria-valuenow={n}
        aria-valuemin={0}
        aria-valuemax={total}
        className="mt-2 h-2.5 border border-line bg-grid"
      >
        <div className="h-full bg-cyan shadow-[0_0_10px_var(--color-cyan)]" style={{ width: `${(n / total) * 100}%` }} />
      </div>
      <p className="mt-2.5 text-[15px] text-ink-soft">
        {n === 0
          ? `Première séance le ${longDate.format(dayAsDate(plan.next?.date ?? plan.startDate))}. D’ici là, quelques footings faciles suffisent.`
          : week && `Cette semaine : ${doneText(week.sessions.filter((s) => s.state === "fait").length)} sur ${week.sessions.length}.`}
        {n > 1 && (
          <span className="block">
            Depuis le début : {doneText(plan.done)}
            {plan.missed > 0 && `, ${plan.missed} manquée${plan.missed > 1 ? "s" : ""}`}.
          </span>
        )}
      </p>
    </section>
  );
}

function TargetSkeleton() {
  return (
    <div className="border-t border-line pt-3" aria-busy="true">
      <p>
        <span className="text-ink-soft">À viser : </span>
        <Txt n={36} />
      </p>
      <p className="mt-1 flex min-h-11 items-center">
        <Txt n={20} />
      </p>
    </div>
  );
}

function PlanSkeleton() {
  return (
    <Loading label="Chargement du plan">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold tracking-[3px] uppercase">
            <Txt n={36} />
          </p>
          <h1 className="glitch mt-1 font-display text-[40px] tracking-[2px] text-white">PLAN</h1>
          <p className="mt-2 text-lg">
            <Txt n={40} />
            <span className="block">
              <Txt n={46} />
            </span>
          </p>
        </div>
        <Legend />
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <div className="min-w-0 flex-[999_1_640px]">
          <div className="border border-line bg-panel/80 p-6 max-md:hidden">
            <div className="flex gap-1.5 text-[13px] tracking-[2px] text-ink-soft uppercase">
              <span className="w-[112px]">Semaine</span>
              {DAYS.map((d) => (
                <span key={d} className="flex-1">
                  {d}
                </span>
              ))}
              <span className="w-[88px] text-right">Temps</span>
            </div>
            {times(16, (w) => (
              <Fragment key={w}>
                {/* Titre de mois, toutes les quatre semaines environ. */}
                {w % 4 === 0 && (
                  <p className="mt-1.5 border-b border-line pt-3 pb-1 font-display text-sm tracking-[3px]">
                    <Txt n={13} />
                  </p>
                )}
                <div className="mt-1.5 flex items-center gap-1.5">
                  <span className="w-[112px] text-[15px] leading-tight">
                    <Txt n={12} />
                    <span className="block text-[13px]">
                      <Txt n={8} />
                    </span>
                  </span>
                  {DAYS.map((d, i) => (
                    <span key={d} className="h-[72px] flex-1 border border-grid">
                      {DEFAULT_DAYS.includes(i + 1) && <Block className="h-full" />}
                    </span>
                  ))}
                  <span className="w-[88px] text-right font-display text-[13px]">
                    <Txt n={6} />
                  </span>
                </div>
              </Fragment>
            ))}
          </div>
          <div className="flex flex-col gap-2 md:hidden">
            <p className="font-display text-sm tracking-[3px]">
              <Txt n={13} />
            </p>
            {times(16, (w) => (
              <div key={w} className="border border-line bg-panel/80 px-3.5">
                <div className="flex min-h-12 items-center justify-between gap-3">
                  <Txt n={22} />
                  <Txt n={8} />
                </div>
                {w < 2 && (
                  <div className="flex flex-col gap-2 pb-3.5">
                    {DEFAULT_DAYS.map((d) => (
                      <Block key={d} className="h-[65px]" />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-4 max-lg:order-first">
          <section className="panel flex flex-col gap-3 p-[18px]" style={glow("var(--color-cyan-light)")}>
            <div>
              <h2 className="text-[13px] font-semibold tracking-[2px] text-ink-soft">PROCHAINE SÉANCE</h2>
              <p className="mt-1 text-xl font-bold">
                <Txt n={34} />
              </p>
              <p className="text-lg font-bold">
                <Txt n={14} />
              </p>
              <p className="leading-snug">
                <Txt n={110} />
              </p>
            </div>
            <p className="leading-snug">
              <Txt n={42} />
            </p>
            <TargetSkeleton />
          </section>
          <section className="panel-plain p-[18px]">
            <h2 className="text-[13px] tracking-[2px] text-ink-soft">PROGRESSION</h2>
            <p className="mt-1 font-display text-[32px] font-extrabold">
              <Txt n={5} />
            </p>
            <Block className="mt-2 h-2.5" />
            <p className="mt-2.5 text-[15px]">
              <Txt n={40} />
            </p>
          </section>
        </div>
      </div>
      <div className="panel-plain flex h-[70px] items-center px-[22px]">
        <Txt n={44} />
      </div>
    </Loading>
  );
}
