import type { Metadata } from "next";
import { Suspense, type CSSProperties } from "react";
import Link from "next/link";
import { dayAsDate } from "@/lib/dates";
import { formatDuration, formatKm, formatPace } from "@/lib/format";
import { getPlanPage, type PlanGoal, type PlanSession, type PlanView } from "@/lib/plan";
import { SESSION_LABELS, sessionDay } from "@/lib/training/labels";
import { adjustmentAction } from "./actions";
import { PlanForm } from "./plan-form";

export const metadata: Metadata = { title: "Plan" };

const DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const DEFAULT_DAYS = [2, 4, 7];
const longDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const km = (m: number) => nf.format(m / 1000);
const glow = (color: string) => ({ "--glow": color }) as CSSProperties;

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
  const { goal, plan, goalChanged, draft } = await getPlanPage();
  const wanted = Number(typeof sp.s === "string" ? sp.s : NaN);
  const selected = plan?.weeks.flatMap((w) => w.sessions).find((s) => s.id === wanted) ?? plan?.next ?? null;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          {goal && (
            <p className="text-sm font-semibold tracking-[3px] text-cyan uppercase">
              Objectif : {goal.race} · {longDate.format(dayAsDate(goal.raceDate))}
              {goal.targetTimeS ? ` · ${formatDuration(goal.targetTimeS)}` : ""}
            </p>
          )}
          <h1 className="glitch mt-1 font-display text-[40px] tracking-[2px] text-white">
            PLAN_{plan?.weeks.length ?? draft?.weeks ?? 12}S
          </h1>
        </div>
        {plan && <Legend />}
      </div>

      {!goal ? (
        <NoGoal />
      ) : !plan ? (
        <Create goal={goal} draft={draft} />
      ) : (
        <>
          {goalChanged && (
            <p role="status" className="border-l-[3px] border-yellow bg-yellow/[0.07] px-4 py-3">
              Ton objectif a changé depuis la création du plan. Refais le plan plus bas pour l’aligner sur la nouvelle
              course.
            </p>
          )}
          <div className="flex flex-wrap items-start gap-5">
            <Grid plan={plan} selectedId={selected?.id} />
            <aside className="flex min-w-0 flex-[1_1_280px] flex-col gap-4 max-lg:order-first">
              {selected && <SessionDetail session={selected} isNext={selected.id === plan.next?.id} today={plan.today} />}
              {plan.adjustment && <Adjustment {...plan.adjustment} />}
              <Progress plan={plan} />
            </aside>
          </div>
          {draft && (
            <details className="panel-plain px-[22px] py-3">
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold tracking-[2px] text-ink-soft hover:text-ink">
                CHANGER MES JOURS OU REFAIRE LE PLAN
              </summary>
              <p className="mt-2 mb-4 text-ink-soft">
                Un nouveau plan remplace celui-ci et repart de ta forme actuelle. Tes courses Garmin restent intactes.
              </p>
              <PlanForm days={plan.days} longDay={plan.longDay} submitLabel="REMPLACER LE PLAN" />
            </details>
          )}
        </>
      )}
    </>
  );
}

function Legend() {
  const items = [
    { label: "Fait", cls: "bg-cyan" },
    { label: "Prévu", cls: "border border-dashed border-ink-soft" },
    { label: "Manqué", cls: "bg-pink" },
    { label: "Course", cls: "bg-yellow" },
  ];
  return (
    <ul className="flex flex-wrap gap-4 text-sm tracking-[1px] uppercase">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={`inline-block size-3 ${i.cls}`} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

function NoGoal() {
  return (
    <section className="panel flex flex-col items-start gap-4 p-6">
      <h2 className="font-display text-base tracking-[3px] text-cyan">MISSION // À DÉFINIR</h2>
      <p>Le plan se construit à rebours depuis la date de ta course. Enregistre d’abord ton objectif.</p>
      <Link
        href="/config"
        className="inline-flex min-h-11 items-center border border-cyan px-5 font-bold tracking-[2px] text-cyan no-underline hover:bg-cyan/10 hover:text-cyan"
      >
        DÉFINIR MON OBJECTIF ›
      </Link>
    </section>
  );
}

function Create({ goal, draft }: { goal: PlanGoal; draft: { startDate: string; weeks: number } | null }) {
  if (!draft) {
    return (
      <p className="panel-plain p-6">
        {goal.race} est trop proche ou déjà passée pour construire un plan : il faut au moins 3 semaines. Tu peux
        changer l’objectif dans <Link href="/config">Config</Link>.
      </p>
    );
  }
  return (
    <section className="panel flex max-w-[780px] flex-col gap-4 p-6">
      <h2 className="font-display text-base tracking-[3px] text-cyan">CRÉER // MON PLAN</h2>
      <p>
        {draft.weeks} semaines, du {longDate.format(dayAsDate(draft.startDate))} jusqu’à la course. Les distances partent de
        tes sorties récentes, puis montent doucement, avec une semaine allégée toutes les 4 semaines.
      </p>
      <p className="text-ink-soft">
        Trois jours par semaine suffisent pour un premier semi. Laisse si possible un jour de repos entre deux séances.
      </p>
      <PlanForm days={DEFAULT_DAYS} longDay={7} submitLabel="CRÉER LE PLAN" />
      <p className="text-sm text-ink-soft">
        Ce plan est une base générale, pas un avis médical. En cas de douleur ou de doute, vois un médecin avant de
        continuer.
      </p>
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
const STATE_LABEL = { fait: "faite", prevu: "prévue", manque: "manquée" };

function cellClass(s: PlanSession) {
  if (s.state === "fait") return "bg-cyan text-night hover:text-night";
  if (s.state === "manque") return "bg-pink text-night hover:text-night";
  if (s.type === "course") return "bg-yellow text-night shadow-[0_0_12px_var(--color-yellow)] hover:text-night";
  return "border border-dashed border-ink-soft text-ink hover:border-cyan hover:text-ink";
}

function Grid({ plan, selectedId }: { plan: PlanView; selectedId?: number }) {
  return (
    <section aria-label="Calendrier du plan" className="min-w-0 flex-[999_1_640px] overflow-x-auto border border-line bg-panel/80 p-[18px]">
      <table className="w-full min-w-[660px] table-fixed border-separate border-spacing-1.5">
        <thead>
          <tr className="text-[13px] tracking-[2px] text-ink-soft uppercase">
            <th scope="col" className="w-[52px] text-left">
              Sem.
            </th>
            {DAYS.map((d) => (
              <th key={d} scope="col" className="text-left">
                {d}
              </th>
            ))}
            <th scope="col" className="w-[84px] text-right">
              Km
            </th>
          </tr>
        </thead>
        <tbody>
          {plan.weeks.map((w) => {
            const current = w.number === plan.currentWeek;
            return (
              <tr
                key={w.number}
                aria-current={current ? "date" : undefined}
                className={current ? "outline outline-pink [box-shadow:0_0_14px_color-mix(in_srgb,var(--color-pink)_40%,transparent)]" : ""}
              >
                <th scope="row" className="pl-1 text-left text-[15px] font-bold" title={`Semaine du ${longDate.format(dayAsDate(w.start))}`}>
                  S{w.number}
                </th>
                {DAYS.map((d, i) => {
                  const s = w.sessions.find((x) => x.day === i + 1);
                  return (
                    <td key={d} className="p-0">
                      {s ? (
                        <Link
                          href={`/plan?s=${s.id}`}
                          scroll={false}
                          aria-current={s.id === selectedId ? "true" : undefined}
                          aria-label={`${sessionDay(s.date)} : ${SESSION_LABELS[s.type]} ${formatKm(s.targetDistanceM)}, ${STATE_LABEL[s.state]}`}
                          className={`flex min-h-11 flex-col items-center justify-center text-[13px] leading-tight font-bold tracking-[1px] uppercase no-underline ${cellClass(s)} ${
                            s.id === selectedId ? "outline-2 outline-offset-2 outline-white" : ""
                          }`}
                        >
                          <span>{SHORT[s.type]}</span>
                          <span>{km(s.targetDistanceM)}</span>
                        </Link>
                      ) : (
                        <span aria-label="Repos" className="flex min-h-11 items-center justify-center border border-grid text-[#4B4680]">
                          ·
                        </span>
                      )}
                    </td>
                  );
                })}
                <td className="pr-1 text-right font-display text-[13px]">
                  {w.start <= plan.today ? (
                    <>
                      <span className="text-cyan">{km(w.doneM)}</span>
                      <span className="text-ink-soft"> / {km(w.plannedM)}</span>
                    </>
                  ) : (
                    km(w.plannedM)
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function SessionDetail({ session: s, isNext, today }: { session: PlanSession; isNext: boolean; today: string }) {
  const color = s.state === "manque" ? "var(--color-pink)" : s.type === "course" ? "var(--color-yellow)" : "var(--color-cyan)";
  const easy = s.type === "footing" || s.type === "sortie_longue";
  const title = s.date === today && s.state === "prevu" ? "SÉANCE DU JOUR" : isNext ? "PROCHAINE SÉANCE" : "SÉANCE CHOISIE";

  return (
    <section className="panel flex flex-col gap-3 p-[18px]" style={glow(color)}>
      <div>
        <h2 className="text-[13px] font-semibold tracking-[2px] text-ink-soft">{title}</h2>
        <p className="mt-1 text-xl font-bold">
          {sessionDay(s.date)} · {SESSION_LABELS[s.type]} {formatKm(s.targetDistanceM)}
        </p>
        {s.estimatedS !== null && s.state === "prevu" && easy && (
          <p className="text-ink-soft">~{formatDuration(s.estimatedS)} à ton allure habituelle</p>
        )}
      </div>
      {s.description && <p className="leading-snug">{s.description}</p>}

      {s.run && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <p>
            <strong className="text-cyan">Faite : </strong>
            {formatKm(s.run.distanceM)} en {formatDuration(s.run.durationS)}
            {s.run.distanceM > 0 && ` (${formatPace(s.run.durationS / (s.run.distanceM / 1000))} /km)`}
            {s.run.date !== s.date && `, ${sessionDay(s.run.date).toLowerCase()}`}
          </p>
          {easy && s.run.hardPct !== null && s.run.hardPct > 30 && (
            <p className="border-l-[3px] border-pink bg-pink/[0.07] px-3 py-2">
              Trop intense pour une séance facile : {s.run.hardPct} % du temps en zones 4 et 5. Ralentis la prochaine fois.
            </p>
          )}
          <Link
            href={`/seance/${s.run.id}`}
            className="flex min-h-11 items-center justify-center border border-cyan text-sm font-bold tracking-[2px] text-cyan no-underline hover:bg-cyan/10 hover:text-cyan"
          >
            VOIR LA SÉANCE ›
          </Link>
        </div>
      )}
      {s.state === "manque" && (
        <p className="text-ink-soft">
          Pas de course trouvée. Ne cherche pas à la rattraper en doublant : reprends à la prochaine séance.
        </p>
      )}
    </section>
  );
}

function Adjustment({ doneM, plannedM, done, planned }: NonNullable<PlanView["adjustment"]>) {
  return (
    <section className="flex flex-col gap-3 border-l-[3px] border-pink bg-pink/[0.07] px-[18px] py-4">
      <h2 className="font-display text-sm tracking-[3px] text-pink">AJUSTEMENT // PROPOSÉ</h2>
      <p className="leading-snug">
        La semaine dernière, tu as fait {done} séance{done > 1 ? "s" : ""} sur {planned}, soit {formatKm(doneM)} sur{" "}
        {formatKm(plannedM)} prévus. Je te propose de repartir un peu plus bas, puis de remonter progressivement jusqu’à la
        course.
      </p>
      <form action={adjustmentAction} className="flex flex-wrap gap-2">
        <button
          name="answer"
          value="accept"
          className="min-h-11 cursor-pointer bg-pink px-3.5 text-sm font-bold tracking-[2px] text-night"
        >
          ACCEPTER
        </button>
        <button
          name="answer"
          value="keep"
          className="min-h-11 cursor-pointer border border-pink px-3.5 text-sm font-bold tracking-[2px] text-pink hover:bg-pink/10"
        >
          GARDER L’ORIGINAL
        </button>
      </form>
    </section>
  );
}

function Progress({ plan }: { plan: PlanView }) {
  const total = plan.weeks.length;
  const last = plan.weeks[total - 1];
  const finished = plan.currentWeek === null && plan.today > last.start;
  const n = finished ? total : (plan.currentWeek ?? 0);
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
          ? `Le plan commence le ${longDate.format(dayAsDate(plan.startDate))}. D’ici là, quelques footings faciles suffisent.`
          : plan.due === 0
            ? "Aucune séance passée pour l’instant."
            : `${plan.done} séance${plan.done > 1 ? "s" : ""} faite${plan.done > 1 ? "s" : ""} sur ${plan.due}`}
      </p>
    </section>
  );
}

function PlanSkeleton() {
  const block = "animate-pulse border border-line bg-panel/60";
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Chargement du plan">
      <h1 className="glitch font-display text-[40px] tracking-[2px] text-white">PLAN</h1>
      <div className="flex flex-wrap gap-5">
        <div className={`${block} h-[640px] flex-[999_1_640px]`} />
        <div className={`${block} h-[300px] flex-[1_1_280px]`} />
      </div>
    </div>
  );
}
