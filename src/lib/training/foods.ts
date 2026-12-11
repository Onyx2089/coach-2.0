// Banque d'aliments : glucides et protéines d'une portion courante, valeurs moyennes arrondies.

export type FoodMoment = "avant" | "pendant" | "apres";

export type Food = {
  name: string;
  portion: string;
  /** Grammes par portion. */
  carbs: number;
  protein: number;
  when: FoodMoment[];
  /** « 250 g de riz cuit », pour `n` portions. */
  say: (n: number) => string;
};

const grams = (per: number, what: string) => (n: number) => `${per * n} g ${what}`;
const count = (one: string, many: string) => (n: number) => `${n} ${n > 1 ? many : one}`;

export const FOODS = {
  banane: { name: "Banane", portion: "1 moyenne", carbs: 25, protein: 1, when: ["avant", "pendant", "apres"], say: count("banane", "bananes") },
  compote: { name: "Compote en gourde", portion: "1 gourde (90 g)", carbs: 13, protein: 0, when: ["avant", "pendant"], say: count("compote", "compotes") },
  dattes: { name: "Dattes", portion: "3 petites (30 g)", carbs: 20, protein: 1, when: ["avant", "pendant"], say: (n) => `${3 * n} petites dattes` },
  pateFruits: { name: "Pâte de fruits", portion: "1 cube (20 g)", carbs: 15, protein: 0, when: ["avant", "pendant"], say: count("pâte de fruits", "pâtes de fruits") },
  gel: { name: "Gel énergétique", portion: "1 gel", carbs: 25, protein: 0, when: ["pendant"], say: count("gel", "gels") },
  isotonique: { name: "Boisson isotonique", portion: "500 ml", carbs: 30, protein: 0, when: ["pendant"], say: (n) => `${500 * n} ml de boisson isotonique` },
  pain: { name: "Pain", portion: "1 tranche (40 g)", carbs: 21, protein: 3, when: ["avant", "apres"], say: count("tranche de pain", "tranches de pain") },
  miel: { name: "Miel", portion: "1 cuillère à soupe", carbs: 16, protein: 0, when: ["avant", "apres"], say: count("cuillère de miel", "cuillères de miel") },
  confiture: { name: "Confiture", portion: "1 cuillère à soupe", carbs: 12, protein: 0, when: ["avant", "apres"], say: count("cuillère de confiture", "cuillères de confiture") },
  avoine: { name: "Flocons d’avoine", portion: "40 g", carbs: 24, protein: 5, when: ["avant", "apres"], say: grams(40, "de flocons d’avoine") },
  riz: { name: "Riz cuit", portion: "100 g", carbs: 28, protein: 3, when: ["avant", "apres"], say: grams(100, "de riz cuit") },
  pates: { name: "Pâtes cuites", portion: "100 g", carbs: 27, protein: 5, when: ["avant", "apres"], say: grams(100, "de pâtes cuites") },
  pommeDeTerre: { name: "Pommes de terre cuites", portion: "100 g", carbs: 18, protein: 2, when: ["avant", "apres"], say: grams(100, "de pommes de terre") },
  patateDouce: { name: "Patate douce cuite", portion: "100 g", carbs: 19, protein: 2, when: ["avant", "apres"], say: grams(100, "de patate douce") },
  lentilles: { name: "Lentilles cuites", portion: "150 g", carbs: 24, protein: 13, when: ["apres"], say: grams(150, "de lentilles cuites") },
  lait: { name: "Lait demi-écrémé", portion: "1 grand verre (250 ml)", carbs: 12, protein: 8, when: ["apres"], say: count("grand verre de lait", "grands verres de lait") },
  skyr: { name: "Skyr", portion: "1 pot (150 g)", carbs: 6, protein: 15, when: ["apres"], say: count("pot de skyr", "pots de skyr") },
  oeufs: { name: "Œufs", portion: "2 œufs", carbs: 1, protein: 13, when: ["avant", "apres"], say: (n) => `${2 * n} œufs` },
  poulet: { name: "Blanc de poulet cuit", portion: "100 g", carbs: 0, protein: 30, when: ["apres"], say: grams(100, "de poulet") },
  thon: { name: "Thon en conserve", portion: "100 g égoutté", carbs: 0, protein: 26, when: ["apres"], say: grams(100, "de thon") },
} satisfies Record<string, Food>;

export type FoodKey = keyof typeof FOODS;
/** Aliments et nombre de portions. */
export type Meal = [FoodKey, number][];

export const mealText = (meal: Meal) => meal.map(([key, n]) => FOODS[key].say(n)).join(" + ");
export const mealTotal = (meal: Meal, of: "carbs" | "protein") => meal.reduce((sum, [key, n]) => sum + FOODS[key][of] * n, 0);
