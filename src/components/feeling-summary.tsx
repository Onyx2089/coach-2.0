import { EFFORTS, PAINS, type Feeling } from "@/lib/training/feeling";

/** « Facile · Gêne légère (genou) », avec une jauge d'effort. */
export function FeelingSummary({ feeling }: { feeling: Feeling }) {
  const color = feeling.effort >= 4 ? "bg-pink" : "bg-cyan";
  const pain = PAINS.find((p) => p.value === feeling.pain);
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span aria-hidden="true" className="flex gap-0.5">
        {EFFORTS.map((e) => (
          <span key={e.value} className={`h-3.5 w-2 ${e.value <= feeling.effort ? color : "bg-line"}`} />
        ))}
      </span>
      <span className="font-bold">{EFFORTS.find((e) => e.value === feeling.effort)?.label}</span>
      {feeling.pain > 0 && pain && (
        <span className="font-bold text-pink">
          {pain.label}
          {feeling.painArea ? ` (${feeling.painArea.toLowerCase()})` : ""}
        </span>
      )}
    </span>
  );
}
