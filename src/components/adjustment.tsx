import { adjustmentAction } from "@/app/(app)/plan/actions";
import { formatDuration } from "@/lib/format";
import type { PlanView } from "@/lib/plan";
import { sessionDay } from "@/lib/training/labels";

type Props = NonNullable<PlanView["adjustment"]>;

function reasonText(a: Props): string {
  if (a.reason === "douleur") {
    const where = a.area && a.area !== "Autre" ? ` (${a.area.toLowerCase()})` : "";
    return a.repeated
      ? `Tu as signalé plusieurs fois la même gêne${where}, la dernière le ${sessionDay(a.date).toLowerCase()}.`
      : `Tu as signalé une douleur${where} le ${sessionDay(a.date).toLowerCase()}. Ne cours pas tant qu’elle est là.`;
  }
  if (a.reason === "effort") return `Ces 7 derniers jours, ${a.count} séances faciles t’ont paru dures.`;
  return `La semaine dernière, tu as fait ${a.done} séance${a.done > 1 ? "s" : ""} sur ${a.planned}, soit ${formatDuration(a.doneS)} de course sur ${formatDuration(a.plannedS)} prévues.`;
}

/** Proposition d'allègement du plan (écran Plan et Dashboard). */
export function Adjustment({ cycle, ...props }: Props & { cycle: boolean }) {
  return (
    <section className="flex flex-col gap-3 border-l-[3px] border-pink bg-pink/[0.07] px-[18px] py-4">
      <h2 className="font-display text-sm tracking-[3px] text-pink">AJUSTEMENT // PROPOSÉ</h2>
      <p className="leading-snug">
        {reasonText(props)} Je te propose de repartir un peu plus bas, puis de remonter progressivement
        {cycle ? "" : " jusqu’à la course"}.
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
