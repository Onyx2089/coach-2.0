import "server-only";
import { and, asc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { goals } from "@/db/schema";
import { requireAuth, requireViewer } from "./auth";
import { parisDay } from "./dates";
import { plannedBase, secondaryRaces } from "./plan";
import { applyRaces, diffSessions, raceWarnings, type SessionChange } from "./training/races";

/** Une course : la principale pilote le plan, les secondaires s'y intègrent (`goals.active`). */
export type Race = {
  id: number;
  name: string;
  date: string;
  distanceM: number;
  /** Temps visé (s) ; null : la finir. */
  targetTimeS: number | null;
  main: boolean;
};

export type RaceInput = Omit<Race, "id"> & { id: number | null };

export type RacePreview = {
  /** Séances modifiées ; null s'il n'y a pas de plan, ou si la course est hors du plan. */
  changes: SessionChange[] | null;
  notes: string[];
  warnings: string[];
};

export async function getRaces(): Promise<{ today: string; races: Race[] }> {
  await requireViewer();
  const rows = await db.select().from(goals).orderBy(asc(goals.raceDate), asc(goals.id));
  return {
    today: parisDay(new Date()).ymd,
    races: rows.map((g) => ({
      id: g.id,
      name: g.race,
      date: g.raceDate,
      distanceM: g.distanceM,
      targetTimeS: g.targetTimeS,
      main: g.active,
    })),
  };
}

/** Contrôles qui dépendent des autres courses. Renvoie un message d'erreur, ou null. */
export async function checkRace(input: RaceInput): Promise<string | null> {
  const { races, today } = await getRaces();
  const current = races.find((r) => r.id === input.id);
  if (input.id !== null && !current) return "Cette course n’existe plus. Recharge la page.";
  if (input.date < today && current?.date !== input.date) return "Choisis une date à venir.";
  const same = races.find((r) => r.id !== input.id && r.date === input.date);
  if (same) return `Tu as déjà « ${same.name} » ce jour-là.`;
  if (current?.main && !input.main) {
    return "C’est ta course principale. Pour la passer en secondaire, choisis d’abord une autre course principale.";
  }
  return null;
}

/** Ce que la course changera dans le plan, sans rien enregistrer. */
export async function previewRace(input: RaceInput): Promise<RacePreview> {
  const [{ races, today }, base, secondaries] = await Promise.all([getRaces(), plannedBase(), secondaryRaces()]);
  const main = races.find((r) => r.main) ?? null;

  if (input.main) {
    const notes = ["Le plan se construit autour de ta course principale : refais-le ensuite depuis l’écran Plan."];
    if (main && main.id !== input.id && main.date >= today) notes.unshift(`« ${main.name} » deviendra une course secondaire.`);
    return { changes: null, notes, warnings: [] };
  }

  const mainDate = main && main.date >= today ? main.date : null;
  const warnings = raceWarnings(input, base?.sessions ?? [], mainDate);
  if (!base) return { changes: null, notes: ["Tu n’as pas encore de plan : elle y sera intégrée quand tu le créeras."], warnings };
  if (input.date > base.end) {
    return { changes: null, notes: ["Elle tombe après ton plan actuel : aucune séance ne change."], warnings };
  }
  const notes = input.date < base.start ? ["Elle tombe avant le début de ton plan : seule la récupération peut le modifier."] : [];
  const others = secondaries.filter((r) => r.id !== input.id);
  const race = {
    id: input.id ?? Number.MAX_SAFE_INTEGER,
    name: input.name,
    date: input.date,
    distanceM: input.distanceM,
    targetTimeS: input.targetTimeS,
    since: secondaries.find((r) => r.id === input.id)?.since ?? today,
  };
  const before = applyRaces(base.sessions, others, base);
  return { changes: diffSessions(before, applyRaces(base.sessions, [...others, race], base)), notes, warnings };
}

export async function saveRace(input: RaceInput): Promise<void> {
  await requireAuth();
  const values = {
    race: input.name,
    raceDate: input.date,
    distanceM: input.distanceM,
    targetTimeS: input.targetTimeS,
    active: input.main,
  };
  await db.transaction(async (tx) => {
    // Une seule course principale à la fois.
    if (input.main) {
      await tx
        .update(goals)
        .set({ active: false, updatedAt: new Date() })
        .where(and(eq(goals.active, true), input.id === null ? undefined : ne(goals.id, input.id)));
    }
    if (input.id === null) await tx.insert(goals).values(values);
    else await tx.update(goals).set({ ...values, updatedAt: new Date() }).where(eq(goals.id, input.id));
  });
}

export async function deleteRace(id: number): Promise<void> {
  await requireAuth();
  await db.delete(goals).where(eq(goals.id, id));
}
