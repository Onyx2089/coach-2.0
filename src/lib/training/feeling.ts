// Ressenti après séance : échelles, conseils et signaux pour le plan. Fonctions pures.

export const EFFORTS = [
  { value: 1, label: "Très facile", hint: "Je pouvais chanter." },
  { value: 2, label: "Facile", hint: "Je faisais des phrases." },
  { value: 3, label: "Modéré", hint: "Quelques mots à la fois." },
  { value: 4, label: "Dur", hint: "Parler était difficile." },
  { value: 5, label: "Très dur", hint: "J’étais à bout." },
] as const;

export const PAINS = [
  { value: 0, label: "Aucune", hint: "Rien à signaler." },
  { value: 1, label: "Gêne légère", hint: "Je la sens, sans changer ma foulée." },
  { value: 2, label: "Douleur", hint: "J’ai boité, ralenti ou arrêté." },
] as const;

export const AREAS = ["Pied", "Cheville", "Tibia", "Mollet", "Genou", "Cuisse", "Hanche", "Dos", "Autre"] as const;

export type Feeling = { effort: number; pain: number; painArea: string | null; note: string | null };
/** Ressenti d'une séance récente, avec son jour (AAAA-MM-JJ) et son type. */
export type DatedFeeling = Pick<Feeling, "effort" | "pain" | "painArea"> & { date: string; type: string };

/** Séances qui doivent rester faciles : un effort dur y est un signe d'allure trop rapide ou de fatigue. */
const isEasyType = (type: string) => type === "footing" || type === "sortie_longue";
export const tooHard = (f: { effort: number; type: string }) => isEasyType(f.type) && f.effort >= 4;

const HARD_RUNS = 2;
const REPEATED_PAIN = 2;

export type Strain =
  | { reason: "douleur"; area: string | null; date: string; repeated: boolean }
  | { reason: "effort"; count: number };

/**
 * Faut-il proposer d'alléger le plan ? Une vraie douleur, la même gêne deux fois, ou deux séances
 * faciles ressenties comme dures. `recent` : ressentis des derniers jours.
 */
export function strainOf(recent: DatedFeeling[]): Strain | null {
  const latest = [...recent].sort((a, b) => b.date.localeCompare(a.date));
  const pain = latest.find((f) => f.pain >= 2);
  if (pain) return { reason: "douleur", area: pain.painArea, date: pain.date, repeated: false };
  const again = latest.find(
    (f) => f.pain === 1 && f.painArea && latest.filter((o) => o.pain === 1 && o.painArea === f.painArea).length >= REPEATED_PAIN,
  );
  if (again) return { reason: "douleur", area: again.painArea, date: again.date, repeated: true };
  const count = latest.filter(tooHard).length;
  return count >= HARD_RUNS ? { reason: "effort", count } : null;
}

/** Conseil affiché après la saisie, le plus important d'abord. */
export function adviceFor(f: Pick<Feeling, "effort" | "pain">, type: string): { tone: "alerte" | "attention" | "ok"; text: string } {
  if (f.pain >= 2) {
    return {
      tone: "alerte",
      text: "Ne cours pas tant que la douleur est là, même si une séance est prévue. Si elle dure plus de quelques jours, si elle gonfle ou si tu as mal en marchant, consulte un médecin ou un kiné.",
    };
  }
  if (f.pain === 1) {
    return {
      tone: "attention",
      text: "Surveille cette gêne. Si tu la sens encore au quotidien, saute la prochaine séance. Si elle augmente en courant, arrête-toi et rentre en marchant.",
    };
  }
  if (tooHard({ effort: f.effort, type })) {
    return {
      tone: "attention",
      text: "Trop dur pour une séance facile. La prochaine fois, pars plus lentement et marche dès que ta fréquence dépasse ta limite.",
    };
  }
  if (f.effort === 5) {
    return { tone: "attention", text: "Grosse séance. Garde la prochaine vraiment facile pour bien récupérer." };
  }
  return { tone: "ok", text: "Rien à changer : continue le plan comme prévu." };
}
