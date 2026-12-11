import type { Metadata } from "next";
import { Suspense, type CSSProperties } from "react";
import Link from "next/link";
import { Block, Loading, times, Txt } from "@/components/skeleton";
import { formatDuration, formatKm } from "@/lib/format";
import { sessionDay } from "@/lib/training/labels";
import { formatRange, getZones, ZONES_DAYS, type ZonesData } from "@/lib/zones";

export const metadata: Metadata = { title: "Zones" };

const glow = (color: string) => ({ "--glow": color }) as CSSProperties;
const pct = (v: number) => `${Math.round(v)} %`;

const ZONES = [
  { name: "Récupération", color: "#4B3FA0", use: "Échauffement, marche, retour au calme." },
  { name: "Endurance", color: "var(--color-cyan)", use: "Footings et sorties longues : c’est ta zone principale." },
  { name: "Entre-deux", color: "var(--color-violet)", use: "Trop rapide pour un footing, trop lente pour un fractionné." },
  { name: "Soutenu", color: "var(--color-pink)", use: "Fractionnés et courses." },
  { name: "Maximal", color: "var(--color-yellow)", use: "Fin de course et sprints, jamais longtemps." },
];

export default function ZonesPage() {
  return (
    <main className="flex flex-col gap-6">
      <h1 className="glitch font-display text-[40px] tracking-[2px] text-white">ZONES</h1>
      <Suspense fallback={<ZonesSkeleton />}>
        <Zones />
      </Suspense>
    </main>
  );
}

async function Zones() {
  const z = await getZones();
  if (z.limits.every((l) => l === null)) {
    return (
      <p className="panel-plain p-6">
        Pas assez de séances récentes avec la fréquence cardiaque pour calculer tes zones. Il en faut au moins deux sur les{" "}
        {ZONES_DAYS} derniers jours.
      </p>
    );
  }
  return (
    <>
      <Targets z={z} />
      <div className="flex flex-wrap items-start gap-5">
        <HeartZones z={z} />
        <EasyRuns z={z} />
      </div>
      <p className="text-[15px] text-ink-soft">
        Ce sont des repères calculés à partir de tes séances, pas un avis médical. Au poignet, la fréquence cardiaque peut
        se tromper de quelques battements : en cas de doute, fie-toi à ta sensation.
      </p>
    </>
  );
}

function Targets({ z }: { z: ZonesData }) {
  const top = z.limits[1];
  const { race } = z;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-base tracking-[3px] text-cyan">ALLURES // À VISER</h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Target
          color="var(--color-cyan)"
          title="Footing et sortie longue"
          value={top ? `Sous ${top} bpm` : "Zone 2"}
          sub={z.easyPace ? `En général ${formatRange(z.easyPace)}` : null}
          feel="Tu peux parler en phrases entières. Si ta fréquence dépasse la limite, ralentis ou marche, même si l’allure te paraît trop lente."
        />
        <Target
          color="var(--color-pink)"
          title="Fractionné, allure soutenue"
          value={z.tempo ? formatRange(z.tempo) : "À estimer"}
          sub={z.tempo ? "D’après ton meilleur effort récent" : null}
          feel={
            z.tempo
              ? "Tu peux dire quelques mots, pas plus. La fréquence met une à deux minutes à monter : règle-toi sur l’allure."
              : "Il faut une course ou un effort soutenu de 4,5 km ou plus sur les 90 derniers jours."
          }
        />
        {race && (
          <Target
            color="var(--color-yellow)"
            title={race.name}
            value={race.pace ? formatRange(race.pace) : "À estimer"}
            sub={
              race.targetTimeS
                ? `Pour viser ${formatDuration(race.targetTimeS)}`
                : race.predictedS
                  ? `Soit ${formatDuration(race.predictedS.from)} à ${formatDuration(race.predictedS.to)} avec ta forme d’aujourd’hui`
                  : null
            }
            feel={
              race.targetTimeS && race.predictedS
                ? `Avec ta forme d’aujourd’hui, l’estimation est de ${formatDuration(race.predictedS.from)} à ${formatDuration(race.predictedS.to)}.`
                : race.predictedS
                  ? "Simple estimation à partir de courses plus courtes. Elle ne compte pas les progrès que le plan doit t’apporter."
                  : "Il faut une course ou un effort soutenu récent pour l’estimer."
            }
          />
        )}
      </div>
    </section>
  );
}

function Target({ color, title, value, sub, feel }: { color: string; title: string; value: string; sub: string | null; feel: string }) {
  return (
    <div className="panel flex flex-col gap-1.5 p-[18px]" style={glow(color)}>
      <h3 className="font-bold [overflow-wrap:anywhere] text-ink-soft">{title}</h3>
      <p className="text-[26px] leading-tight font-bold">{value}</p>
      {sub && <p className="font-semibold">{sub}</p>}
      <p className="mt-1 leading-snug text-ink-soft">{feel}</p>
    </div>
  );
}

/** « moins de 124 », « 124 à 147 », « 190 et plus » ; null si une limite manque. */
function bpmRange(limits: (number | null)[], i: number): string | null {
  const from = i === 0 ? null : limits[i - 1];
  const to = i === 4 ? null : limits[i];
  if (i === 0) return to ? `moins de ${to}` : null;
  if (i === 4) return from ? `${from} et plus` : null;
  return from && to ? `${from} à ${to - 1}` : from ? `à partir de ${from}` : to ? `jusqu’à ${to - 1}` : null;
}

function HeartZones({ z }: { z: ZonesData }) {
  return (
    <section className="panel-plain flex min-w-0 flex-[1_1_440px] flex-col gap-4 p-[22px]">
      <div>
        <h2 className="font-display text-base tracking-[3px] text-cyan">ZONES // CARDIAQUES</h2>
        <p className="mt-1.5 text-ink-soft">
          Garmin ne transmet pas les limites de ta montre : elles sont retrouvées à partir de tes {z.sampleSize} dernières
          séances, à 2 battements près environ.
          {z.maxHr ? ` Fréquence la plus haute enregistrée : ${z.maxHr} bpm.` : ""}
        </p>
      </div>
      <ul className="flex flex-col">
        {ZONES.map((zone, i) => {
          const share = z.share?.[i] ?? 0;
          return (
            <li key={zone.name} className="flex flex-col gap-1 border-t border-line py-3 first:border-t-0 first:pt-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="text-[17px] font-bold">
                  <span aria-hidden="true" className="mr-2 inline-block size-3" style={{ background: zone.color }} />
                  Zone {i + 1} · {zone.name}
                </span>
                <span className="text-[17px] font-bold">
                  {bpmRange(z.limits, i) ?? "—"}
                  <span className="text-sm font-semibold text-ink-soft"> bpm</span>
                </span>
              </div>
              <p className="text-[15px] text-ink-soft">{zone.use}</p>
              {z.share && (
                <div className="flex items-center gap-2.5">
                  <div className="h-2 flex-1 bg-grid" aria-hidden="true">
                    <div className="h-full rounded-r-[4px]" style={{ width: `${share}%`, background: zone.color }} />
                  </div>
                  <span className="w-[118px] text-right text-sm text-ink-soft">{pct(share)} du temps</span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-ink-soft">Répartition sur toutes tes séances des {ZONES_DAYS} derniers jours.</p>
    </section>
  );
}

const PARTS = [
  { key: "easyPct", label: "Zones 1 et 2", color: "var(--color-cyan)" },
  { key: "midPct", label: "Zone 3", color: "var(--color-violet)" },
  { key: "hardPct", label: "Zones 4 et 5", color: "var(--color-pink)" },
] as const;

function EasyRuns({ z }: { z: ZonesData }) {
  if (!z.easyTotal) return null;
  const easy = z.easyTotal.easyPct;
  return (
    <section className="panel-plain flex min-w-0 flex-[1_1_440px] flex-col gap-4 p-[22px]">
      <div>
        <h2 className="font-display text-base tracking-[3px] text-cyan">FOOTINGS // ASSEZ LENTS ?</h2>
        <p className="mt-2 text-[34px] leading-none font-bold">{pct(easy)}</p>
        <p className="mt-1">du temps de tes footings et sorties longues se passe en zone 1 ou 2, sur {ZONES_DAYS} jours.</p>
        <p className="mt-2 border-l-[3px] border-yellow bg-yellow/[0.07] px-3 py-2">
          {easy >= 80
            ? "C’est le bon rythme : garde ces footings faciles."
            : `Vise au moins 80 %. Pour y arriver, ralentis dès les premières minutes${z.limits[1] ? ` et reste sous ${z.limits[1]} bpm` : ""}.`}
        </p>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {PARTS.map((p) => (
          <li key={p.key} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block size-3" style={{ background: p.color }} />
            {p.label}
          </li>
        ))}
      </ul>
      <ul className="flex flex-col">
        {z.easyRuns.map((r) => (
          <li key={r.id}>
            <Link
              href={`/seance/${r.id}`}
              title={PARTS.map((p) => `${p.label} : ${pct(r[p.key])}`).join("\n")}
              aria-label={`${sessionDay(r.date)}, ${formatKm(r.distanceM)} : ${PARTS.map((p) => `${p.label} ${pct(r[p.key])}`).join(", ")}`}
              className="flex min-h-11 items-center gap-3 border-t border-line py-2 text-ink no-underline hover:bg-cyan/[0.06] hover:text-ink"
            >
              <span className="w-[84px] shrink-0 text-[15px] font-bold">{sessionDay(r.date)}</span>
              <span className="w-[54px] shrink-0 text-right text-[15px] text-ink-soft">{formatKm(r.distanceM)}</span>
              <span className="flex h-3 min-w-0 flex-1 gap-0.5" aria-hidden="true">
                {PARTS.map((p) =>
                  r[p.key] > 0 ? <span key={p.key} style={{ width: `${r[p.key]}%`, background: p.color }} /> : null,
                )}
              </span>
              <span className="w-[46px] shrink-0 text-right font-bold">{pct(r.easyPct)}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-sm text-ink-soft">À droite : la part passée en zone 1 ou 2.</p>
    </section>
  );
}

function ZonesSkeleton() {
  const targets = [
    { color: "var(--color-cyan)", title: "Footing et sortie longue", feel: 135 },
    { color: "var(--color-pink)", title: "Fractionné, allure soutenue", feel: 120 },
    { color: "var(--color-yellow)", title: null, feel: 115 },
  ];
  return (
    <Loading label="Chargement des zones">
      <section className="flex flex-col gap-3">
        <h2 className="font-display text-base tracking-[3px] text-cyan">ALLURES // À VISER</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {targets.map((t) => (
            <div key={t.color} className="panel flex flex-col gap-1.5 p-[18px]" style={glow(t.color)}>
              <h3 className="font-bold text-ink-soft">{t.title ?? <Txt n={18} />}</h3>
              <p className="text-[26px] leading-tight font-bold">
                <Txt n={15} />
              </p>
              <p className="font-semibold">
                <Txt n={30} />
              </p>
              <p className="mt-1 leading-snug">
                <Txt n={t.feel} />
              </p>
            </div>
          ))}
        </div>
      </section>
      <div className="flex flex-wrap items-start gap-5">
        <section className="panel-plain flex min-w-0 flex-[1_1_440px] flex-col gap-4 p-[22px]">
          <div>
            <h2 className="font-display text-base tracking-[3px] text-cyan">ZONES // CARDIAQUES</h2>
            <p className="mt-1.5">
              <Txt n={205} />
            </p>
          </div>
          <ul className="flex flex-col">
            {ZONES.map((zone, i) => (
              <li key={zone.name} className="flex flex-col gap-1 border-t border-line py-3 first:border-t-0 first:pt-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[17px] font-bold">
                  <span>
                    <span aria-hidden="true" className="mr-2 inline-block size-3" style={{ background: zone.color }} />
                    Zone {i + 1} · {zone.name}
                  </span>
                  <Txt n={13} />
                </div>
                <p className="text-[15px] text-ink-soft">{zone.use}</p>
                <div className="flex items-center gap-2.5">
                  <Block className="h-2 flex-1" />
                  <span className="w-[118px] text-right text-sm">
                    <Txt n={13} />
                  </span>
                </div>
              </li>
            ))}
          </ul>
          <p className="text-sm text-ink-soft">Répartition sur toutes tes séances des {ZONES_DAYS} derniers jours.</p>
        </section>
        <section className="panel-plain flex min-w-0 flex-[1_1_440px] flex-col gap-4 p-[22px]">
          <div>
            <h2 className="font-display text-base tracking-[3px] text-cyan">FOOTINGS // ASSEZ LENTS ?</h2>
            <p className="mt-2 text-[34px] leading-none font-bold">
              <Txt n={4} />
            </p>
            <p className="mt-1">
              <Txt n={95} />
            </p>
            <p className="mt-2 border-l-[3px] border-yellow bg-yellow/[0.07] px-3 py-2">
              <Txt n={118} />
            </p>
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {PARTS.map((p) => (
              <li key={p.key} className="flex items-center gap-1.5">
                <span aria-hidden="true" className="inline-block size-3" style={{ background: p.color }} />
                {p.label}
              </li>
            ))}
          </ul>
          <ul className="flex flex-col">
            {times(8, (i) => (
              <li key={i} className="flex min-h-11 items-center gap-3 border-t border-line py-2 text-[15px]">
                <span className="w-[84px] shrink-0">
                  <Txt n={10} />
                </span>
                <span className="w-[54px] shrink-0 text-right">
                  <Txt n={5} />
                </span>
                <Block className="h-3 min-w-0 flex-1" />
                <span className="w-[46px] shrink-0 text-right">
                  <Txt n={4} />
                </span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-ink-soft">À droite : la part passée en zone 1 ou 2.</p>
        </section>
      </div>
    </Loading>
  );
}
