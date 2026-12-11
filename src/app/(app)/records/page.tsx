import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Block, Ghost, Loading, times, Txt } from "@/components/skeleton";
import { addDays, dayAsDate, isoWeek } from "@/lib/dates";
import { formatClock, formatKm } from "@/lib/format";
import { getRecordsPage } from "@/lib/records";
import { BADGE_COUNTS, BADGE_GROUPS, type Badge, type Mark, type Records } from "@/lib/training/records";

export const metadata: Metadata = { title: "Records" };

const TABS = [
  { key: "tous", label: "Tous" },
  { key: "debloques", label: "Débloqués" },
  { key: "en-cours", label: "En cours" },
] as const;
type Tab = (typeof TABS)[number]["key"];

/** Un record de moins de deux semaines est signalé comme nouveau. */
const NEW_DAYS = 14;

const dayFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const monthFmt = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const longDay = (ymd: string) => dayFmt.format(dayAsDate(ymd)).replace(/^1 /, "1er ");

export default function RecordsPage({ searchParams }: PageProps<"/records">) {
  return (
    <main className="flex flex-col gap-6">
      <Suspense fallback={<RecordsSkeleton />}>
        <RecordsScreen searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function RecordsScreen({ searchParams }: { searchParams: PageProps<"/records">["searchParams"] }) {
  const { succes } = await searchParams;
  const tab: Tab = TABS.find((t) => t.key === succes)?.key ?? "tous";
  const { today, since, records, badges } = await getRecordsPage();
  const done = badges.filter((b) => b.unlocked).length;
  const shown = badges.filter((b) => tab === "tous" || (tab === "debloques") === (b.unlocked !== null));

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="glitch font-display text-[29px] tracking-[1px] text-white sm:text-[40px] sm:tracking-[2px]">HALL_OF_FAME</h1>
        {since && (
          <p className="text-ink-soft">Calculé sur tes séances depuis {monthFmt.format(dayAsDate(since))}</p>
        )}
      </div>

      <section>
        <h2 className="mb-3 font-display text-[15px] tracking-[3px] text-cyan">RECORDS PERSONNELS</h2>
        <RecordCards records={records} today={today} />
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-[15px] tracking-[3px] text-pink">
            SUCCÈS <span className="text-yellow">{done} / {badges.length}</span>
          </h2>
          <nav aria-label="Filtrer les succès" className="flex flex-wrap gap-2">
            {TABS.map((t) => (
              <Link
                key={t.key}
                href={t.key === "tous" ? "/records" : `/records?succes=${t.key}`}
                scroll={false}
                aria-current={t.key === tab ? "true" : undefined}
                className={`flex min-h-11 items-center border px-3.5 text-sm font-bold tracking-[2px] uppercase no-underline ${
                  t.key === tab
                    ? "border-pink bg-pink text-night hover:text-night"
                    : "border-line text-ink hover:border-pink hover:text-ink"
                }`}
              >
                {t.label}
              </Link>
            ))}
          </nav>
        </div>
        {shown.length ? (
          <div className="flex flex-col gap-6">
            {BADGE_GROUPS.map((group) => {
              const all = badges.filter((b) => b.group === group);
              const list = shown.filter((b) => b.group === group);
              if (!list.length) return null;
              return (
                <div key={group}>
                  <h3 className="mb-2.5 text-sm font-bold tracking-[2px] text-ink-soft uppercase">
                    {group} · {all.filter((b) => b.unlocked).length} / {all.length}
                  </h3>
                  <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5">
                    {list.map((b) => (
                      <BadgeCard key={b.code} badge={b} />
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-ink-soft">
            {tab === "debloques" ? "Aucun succès pour l’instant : le premier arrive à 5 km." : "Tu as tout débloqué !"}
          </p>
        )}
      </section>
    </>
  );
}

function RecordCards({ records: r, today }: { records: Records; today: string }) {
  const weeks = (n: number) => `${n} semaine${n > 1 ? "s" : ""}`;
  const onDay = (m: Mark) => longDay(m.date);
  const cards: { label: string; mark: Mark | null; value: (v: number) => string; detail: (m: Mark) => string; pace?: number }[] = [
    { label: "1 km", mark: r.km1, value: formatClock, detail: onDay },
    { label: "5 km", mark: r.km5, value: formatClock, detail: onDay, pace: 5 },
    { label: "10 km", mark: r.km10, value: formatClock, detail: onDay, pace: 10 },
    { label: "Semi", mark: r.half, value: formatClock, detail: onDay, pace: 21.0975 },
    { label: "Marathon", mark: r.marathon, value: formatClock, detail: onDay, pace: 42.195 },
    { label: "Plus longue sortie", mark: r.longest, value: formatKm, detail: onDay },
    { label: "Meilleure semaine", mark: r.week, value: formatKm, detail: (m) => `Semaine ${isoWeek(m.date)}, du ${longDay(m.date)}` },
    {
      label: "Plus longue série",
      mark: r.streak,
      value: weeks,
      detail: () => `Avec au moins une sortie. En ce moment : ${r.currentStreak}`,
    },
  ];
  return (
    <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(230px,1fr))] sm:gap-3.5">
      {cards.map(({ label, mark, value, detail, pace }) => {
        const isNew = mark !== null && mark.runId !== null && addDays(mark.date, NEW_DAYS) >= today;
        return (
          <li
            key={label}
            className={`flex flex-col items-start min-w-0 border bg-panel/80 p-3 sm:p-4 ${
              isNew ? "border-yellow shadow-[0_0_16px_color-mix(in_srgb,var(--color-yellow)_33%,transparent)]" : "border-line"
            }`}
          >
            <h3 className="text-[13px] tracking-[1px] text-ink-soft uppercase sm:tracking-[2px]">{label}</h3>
            <p className="mt-1.5 font-display text-[19px] font-extrabold uppercase sm:text-[24px]">{mark ? value(mark.value) : "—"}</p>
            <p className="mt-1 text-[15px] text-ink-soft">
              {mark ? detail(mark) : "Pas encore couru"}
              {mark && pace ? ` · ${formatClock(mark.value / pace)} /km` : ""}
            </p>
            {isNew && <p className="mt-2 bg-yellow px-2 py-0.5 text-xs font-bold tracking-[1px] text-night">NOUVEAU RECORD</p>}
            {mark?.runId && (
              <Link href={`/seance/${mark.runId}`} aria-label={`Voir la séance du record ${label}`} className="mt-auto flex min-h-11 items-center">
                Voir la séance ›
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function BadgeCard({ badge: b }: { badge: Badge }) {
  const on = b.unlocked !== null;
  const pct = Math.round(b.progress * 100);
  return (
    <li className={`flex items-center gap-3.5 border bg-panel/80 p-3.5 ${on ? "border-pink" : "border-line"}`}>
      <span
        aria-hidden="true"
        className={`flex h-[62px] w-14 shrink-0 items-center justify-center font-display text-[13px] font-extrabold [clip-path:polygon(50%_0,100%_25%,100%_75%,50%_100%,0_75%,0_25%)] ${
          on ? "bg-pink text-night" : "bg-line text-ink-soft"
        }`}
      >
        {b.code}
      </span>
      <div className="min-w-0 flex-1">
        <h4 className="text-[17px] leading-tight font-bold">{b.name}</h4>
        <p className="text-[15px] leading-tight text-ink-soft">{b.text}</p>
        {b.unlocked ? (
          <p className="mt-1.5 text-sm font-bold text-pink">Débloqué le {longDay(b.unlocked.date)}</p>
        ) : (
          <>
            <div
              role="progressbar"
              aria-label={b.name}
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="mt-2 h-1.5 bg-grid"
            >
              <div className="h-full bg-cyan" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-1 text-sm text-ink-soft">{b.status}</p>
          </>
        )}
      </div>
    </li>
  );
}

function RecordsSkeleton() {
  const cards = ["1 km", "5 km", "10 km", "Semi", "Marathon", "Plus longue sortie", "Meilleure semaine", "Plus longue série"];
  return (
    <Loading label="Chargement des records">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="glitch font-display text-[29px] tracking-[1px] text-white sm:text-[40px] sm:tracking-[2px]">HALL_OF_FAME</h1>
        <p>
          <Txt n={44} />
        </p>
      </div>
      <section>
        <h2 className="mb-3 font-display text-[15px] tracking-[3px] text-cyan">RECORDS PERSONNELS</h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(230px,1fr))] sm:gap-3.5">
          {cards.map((label) => (
            <div key={label} className="flex min-w-0 flex-col items-start border border-line bg-panel/80 p-3 sm:p-4">
              <p className="text-[13px] tracking-[1px] text-ink-soft uppercase sm:tracking-[2px]">{label}</p>
              <p className="mt-1.5 font-display text-[19px] font-extrabold sm:text-[24px]">
                <Txt n={6} />
              </p>
              <p className="mt-1 text-[15px]">
                <Txt n={30} />
              </p>
              <p className="mt-auto flex min-h-11 items-center">
                <Txt n={14} />
              </p>
            </div>
          ))}
        </div>
      </section>
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-[15px] tracking-[3px] text-pink">
            SUCCÈS <Txt n={7} />
          </h2>
          <div className="flex flex-wrap gap-2">
            {TABS.map((t) => (
              <Ghost key={t.key} className="px-3.5 uppercase">
                {t.label}
              </Ghost>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-6">
          {BADGE_GROUPS.map((group, g) => (
            <div key={group}>
              <h3 className="mb-2.5 text-sm font-bold tracking-[2px] text-ink-soft uppercase">{group}</h3>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5">
                {times(BADGE_COUNTS[g], (i) => (
                  <div key={i} className="flex items-center gap-3.5 border border-line bg-panel/80 p-3.5">
                    <Block className="h-[62px] w-14 shrink-0 [clip-path:polygon(50%_0,100%_25%,100%_75%,50%_100%,0_75%,0_25%)]" />
                    <div className="min-w-0 flex-1 leading-tight">
                      <p className="text-[17px] font-bold">
                        <Txt n={14} />
                      </p>
                      <p className="text-[15px]">
                        <Txt n={24} />
                      </p>
                      <Block className="mt-2 h-1.5" />
                      <p className="mt-1 text-sm leading-normal">
                        <Txt n={22} />
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </Loading>
  );
}
