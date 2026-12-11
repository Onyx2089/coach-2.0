/** Onglets de l'écran Progression. `dated` : la vue dépend de la période choisie. */
export const VIEWS = [
  { key: "objectif", label: "Objectif", question: "Est-ce que je tiendrai la distance ?", color: "var(--color-cyan)", dated: false },
  { key: "forme", label: "Forme", question: "Est-ce que mon niveau monte ?", color: "var(--color-violet-light)", dated: true },
  { key: "regularite", label: "Régularité", question: "Est-ce que je cours assez souvent ?", color: "var(--color-green)", dated: true },
] as const;
export type ViewKey = (typeof VIEWS)[number]["key"];
