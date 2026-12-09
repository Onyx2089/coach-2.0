import { setRunType } from "@/app/(app)/historique/actions";
import { RUN_TYPES, type RunDetail } from "@/lib/history";

const ZONES = [
  { key: "z1", label: "Z1", color: "#4B3FA0" },
  { key: "z2", label: "Z2", color: "var(--color-cyan)" },
  { key: "z3", label: "Z3", color: "var(--color-violet)" },
  { key: "z4", label: "Z4", color: "var(--color-pink)" },
  { key: "z5", label: "Z5", color: "var(--color-yellow)" },
] as const;

/** Répartition du temps par zone cardiaque. */
export function HrZones({ zones }: { zones: RunDetail["hrZones"] }) {
  const total = zones ? Object.values(zones).reduce((a, b) => a + b, 0) : 0;
  if (!zones || !total) return <p className="text-sm text-ink-soft">Pas de données cardiaques.</p>;
  const shares = ZONES.map((z) => ({ ...z, pct: ((zones[z.key] ?? 0) / total) * 100 }));
  return (
    <>
      <div className="flex h-3 gap-0.5" aria-hidden="true">
        {shares.map((z) =>
          z.pct > 0 ? (
            <div key={z.key} title={`${z.label} : ${Math.round(z.pct)} %`} style={{ width: `${z.pct}%`, background: z.color }} />
          ) : null,
        )}
      </div>
      <ul className="mt-1.5 flex flex-wrap justify-between gap-x-1 text-[13px] tracking-tight text-ink-soft">
        {shares.map((z) => (
          <li key={z.key} className="flex items-center gap-1">
            <span aria-hidden="true" className="inline-block size-2" style={{ background: z.color }} />
            {z.label} <span className="text-ink">{Math.round(z.pct)} %</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Correction du type de séance, deviné à l'import. */
export function RunTypeForm({ id, type, className = "" }: { id: number; type: RunDetail["type"]; className?: string }) {
  return (
    <form action={setRunType} className={`flex flex-col gap-1.5 ${className}`}>
      <input type="hidden" name="id" value={id} />
      <label htmlFor="run-type" className="text-sm font-bold tracking-[2px] text-ink-soft">
        TYPE DE SÉANCE
      </label>
      <div className="flex gap-2">
        <select
          key={`${id}-${type}`}
          id="run-type"
          name="type"
          defaultValue={type}
          className="min-h-11 min-w-0 flex-1 border border-line bg-night px-3 text-[17px] text-ink [color-scheme:dark] focus:border-cyan focus:outline-none"
        >
          {RUN_TYPES.map((x) => (
            <option key={x.key} value={x.key}>
              {x.label}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="min-h-11 cursor-pointer border border-cyan px-4 text-sm font-bold tracking-[2px] text-cyan hover:bg-cyan/10"
        >
          CORRIGER
        </button>
      </div>
      <p className="text-xs text-ink-soft">
        Le type est deviné à l’import (nom, distance, durée). Une correction n’est pas écrasée par la synchro.
      </p>
    </form>
  );
}
