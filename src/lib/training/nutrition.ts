// Repères de nutrition autour d'une séance ou d'une course. Fonctions pures, sans IA.
//
// Sources des repères (recommandations courantes en nutrition du sport) :
// - avant un effort long : 1 à 4 g de glucides par kg, d'autant plus qu'on mange tôt ;
// - moins d'une heure d'effort : l'eau suffit ;
// - à partir de 75 min environ : 30 à 60 g de glucides par heure ;
// - après un effort long ou intense : 1 g de glucides par kg et 20 à 30 g de protéines dans les deux heures ;
// - réserves à remplir avant une course de plus de 90 min seulement ;
// - boire à la soif pendant, puis 1,25 à 1,5 fois l'eau perdue après.

import type { Meal } from "./foods";
import type { SESSION_LABELS } from "./labels";

/** Les quantités sont données pour ce poids : l'appli ne connaît pas celui de l'utilisateur. */
export const REFERENCE_KG = 70;

export const FUEL_KINDS = [
  { key: "footing", label: "Footing" },
  { key: "longue", label: "Sortie longue" },
  { key: "seuil", label: "Seuil" },
  { key: "vma", label: "VMA" },
  { key: "course", label: "Course" },
] as const;
export const FUEL_DURATIONS = [
  { key: 30, label: "30 min" },
  { key: 45, label: "45 min" },
  { key: 60, label: "1 h" },
  { key: 90, label: "1 h 30" },
  { key: 120, label: "2 h" },
  { key: 150, label: "2 h 30 et +" },
] as const;
export const FUEL_DELAYS = [
  { key: "3h", label: "3 h et +" },
  { key: "2h", label: "2 h" },
  { key: "1h", label: "1 h" },
  { key: "30min", label: "30 min" },
  { key: "rien", label: "Pas le temps" },
] as const;

export type FuelChoice = {
  kind: (typeof FUEL_KINDS)[number]["key"];
  minutes: (typeof FUEL_DURATIONS)[number]["key"];
  delay: (typeof FUEL_DELAYS)[number]["key"];
};

export type FuelStep = {
  /** Glucides à viser (g) ; null : rien à compter. */
  carbs: number | null;
  protein?: number;
  tip: string;
  meals: Meal[];
};
export type FuelPlan = { before: FuelStep; during: FuelStep; after: FuelStep; race: string[] };

/** Au-delà, les réserves ne suffisent plus : il faut du sucre pendant l'effort. */
const NEEDS_CARBS_MIN = 75;
/** Au-delà, remplir ses réserves les jours d'avant devient utile. */
const NEEDS_LOADING_MIN = 90;

/** Glucides avant (g), selon le temps qui reste pour manger. */
const BEFORE = {
  long: { "3h": 140, "2h": 105, "1h": 50, "30min": 25 },
  short: { "3h": 70, "2h": 50, "1h": 25, "30min": 15 },
} as const;

const BEFORE_MEALS: Record<number, Meal[]> = {
  140: [
    [["pates", 3], ["pain", 1], ["banane", 1], ["compote", 1]],
    [["riz", 3], ["oeufs", 1], ["banane", 1], ["miel", 1], ["compote", 1]],
  ],
  105: [
    [["riz", 2.5], ["oeufs", 1], ["banane", 1], ["compote", 1]],
    [["avoine", 2], ["banane", 1], ["miel", 2]],
  ],
  70: [
    [["riz", 1.5], ["oeufs", 1], ["banane", 1]],
    [["avoine", 1], ["banane", 1], ["miel", 1]],
  ],
  50: [
    [["pain", 1], ["confiture", 1], ["compote", 1]],
    [["banane", 1], ["pain", 1]],
  ],
  25: [[["banane", 1]], [["compote", 2]]],
  15: [[["compote", 1]], [["pateFruits", 1]]],
};

const BEFORE_TIP = {
  "3h": "Tu as le temps pour un vrai repas : des féculents, peu de gras et peu de fibres.",
  "2h": "Un repas plus léger, facile à digérer.",
  "1h": "Une petite collation sucrée, sans gras, pour ne pas courir le ventre lourd.",
  "30min": "Juste une bouchée sucrée, seulement si tu as faim.",
} as const;

const DURING_MEALS: Record<number, Meal[]> = {
  40: [
    [["gel", 1], ["compote", 1]],
    [["isotonique", 1], ["compote", 1]],
  ],
  50: [
    [["gel", 2]],
    [["isotonique", 1], ["dattes", 1]],
  ],
  60: [
    [["gel", 2], ["compote", 1]],
    [["isotonique", 1], ["pateFruits", 2]],
  ],
};

const AFTER_MEALS: Meal[] = [
  [["skyr", 1], ["avoine", 1], ["banane", 1], ["miel", 1]],
  [["riz", 2], ["poulet", 1], ["compote", 1]],
  [["pain", 2], ["confiture", 1], ["lait", 1], ["oeufs", 1]],
];

function before({ kind, minutes, delay }: FuelChoice): FuelStep {
  const long = minutes >= NEEDS_CARBS_MIN;
  if (delay === "rien") {
    const tip = long
      ? "Prends du sucre dès les 20 premières minutes de course, et mange mieux la veille au soir."
      : kind === "footing" || kind === "longue"
        ? "Ce n’est pas gênant : pour une sortie facile d’une heure au plus, tes réserves suffisent."
        : "Une séance dure le ventre vide passe mal : prends au moins quelques gorgées de boisson sucrée avant l’échauffement.";
    return { carbs: null, tip, meals: [] };
  }
  const carbs = BEFORE[long ? "long" : "short"][delay];
  return { carbs, tip: BEFORE_TIP[delay], meals: BEFORE_MEALS[carbs] };
}

function during({ minutes }: FuelChoice): FuelStep {
  if (minutes < NEEDS_CARBS_MIN) {
    return { carbs: null, tip: "Tes réserves suffisent pour cette durée. De l’eau si tu as soif ou s’il fait chaud.", meals: [] };
  }
  const carbs = minutes < 120 ? 40 : minutes < 150 ? 50 : 60;
  return {
    carbs,
    tip: "Commence vers 30 min, avant d’avoir faim, puis répartis en petites prises toutes les 20 à 30 min.",
    meals: DURING_MEALS[carbs],
  };
}

function after({ kind, minutes }: FuelChoice): FuelStep {
  const demanding = minutes >= 60 || (kind !== "footing" && kind !== "longue");
  if (!demanding) return { carbs: null, tip: "Ton repas habituel suffit. Pas besoin de boisson ou de barre de récupération.", meals: [] };
  return {
    carbs: REFERENCE_KG,
    protein: 20,
    tip: "Dans les 2 h : des glucides pour refaire tes réserves, des protéines pour réparer tes muscles. Plus tôt si tu recours le lendemain.",
    meals: AFTER_MEALS,
  };
}

/** Ce qu'il faut manger autour d'une séance. `during.carbs` est par heure. */
export function fuelPlan(choice: FuelChoice): FuelPlan {
  const race: string[] = [];
  if (choice.kind === "course") {
    race.push("Rien de nouveau le jour J : essaie le repas, la boisson et les gels pendant tes sorties longues.");
    if (choice.minutes >= NEEDS_LOADING_MIN) {
      race.push("Les 2 jours d’avant, augmente la part de féculents à chaque repas, sans te gaver, et limite les fibres et le gras.");
    }
  }
  return { before: before(choice), during: during(choice), after: after(choice), race };
}

/** Choix de départ du formulaire, d'après une séance du plan. */
export function choiceFor(type: keyof typeof SESSION_LABELS, durationS: number): FuelChoice {
  const kind = type === "sortie_longue" ? "longue" : type === "fractionne" ? "seuil" : type === "course" ? "course" : "footing";
  const min = durationS / 60;
  const { key } = FUEL_DURATIONS.reduce((a, d) => (Math.abs(d.key - min) < Math.abs(a.key - min) ? d : a));
  return { kind, minutes: key, delay: "2h" };
}

const round50 = (ml: number) => Math.round(ml / 50) * 50;

/** Eau à boire dans les heures qui suivent, d'après l'eau perdue estimée par la montre (ml). */
export function drinkAfter(lostMl: number): { from: number; to: number } {
  return { from: round50(lostMl * 1.25), to: round50(lostMl * 1.5) };
}

/** Séance qui demande un vrai repas de récupération : longue ou menée à haute intensité. */
export const isDemanding = (durationS: number, hardPct: number | null) =>
  durationS >= 60 * 60 || (durationS >= 30 * 60 && (hardPct ?? 0) >= 50);

export const RECOVERY_MEALS = [
  "Riz, poulet et légumes, puis un yaourt",
  "Pâtes au thon et à la tomate, puis un fruit",
  "Omelette, pommes de terre et salade",
  "Lentilles, riz et œuf",
];
export const LIGHT_MEALS = ["Ton repas habituel", "Soupe, pain et fromage", "Salade composée avec des œufs"];
