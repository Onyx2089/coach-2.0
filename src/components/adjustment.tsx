import { adjustmentAction } from "@/app/(app)/plan/actions";
import { formatKm } from "@/lib/format";
import type { PlanView } from "@/lib/plan";

/** Proposition d'allègement après une semaine trop peu courue (écran Plan et Dashboard). */
export function Adjustment({ doneM, plannedM, done, planned }: NonNullable<PlanView["adjustment"]>) {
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
