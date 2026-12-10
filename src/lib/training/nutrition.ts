// Repères de nutrition autour d'une séance ou d'une course. Fonctions pures, sans IA.
//
// Sources des repères (recommandations courantes en nutrition du sport) :
// - moins d'une heure d'effort : l'eau suffit ;
// - à partir de 75 min environ : 30 à 60 g de glucides par heure ;
// - après un effort long ou intense : glucides et 20 à 30 g de protéines dans les deux heures ;
// - réserves à remplir avant une course de plus de 90 min seulement ;
// - boire à la soif pendant, puis 1,25 à 1,5 fois l'eau perdue après.

import type { SESSION_LABELS } from "./labels";

type SessionType = keyof typeof SESSION_LABELS;

export type FuelStep = { title: string; tips: string[] };

const MIN = 60;
/** Au-delà, les réserves ne suffisent plus : il faut du sucre pendant l'effort. */
const NEEDS_CARBS = 75 * MIN;
/** Au-delà, remplir ses réserves les jours d'avant devient utile. */
const NEEDS_LOADING = 90 * MIN;
const GEL_EVERY = 35 * MIN;
const FIRST_GEL = 40 * MIN;
/** Un gel pris juste avant l'arrivée n'a pas le temps d'agir. */
const LAST_GEL_BEFORE_END = 15 * MIN;

/** Moments où prendre un gel (secondes depuis le départ) ; vide si l'effort est assez court. */
export function gelTimes(durationS: number): number[] {
  const times: number[] = [];
  if (durationS < NEEDS_CARBS) return times;
  for (let t = FIRST_GEL; t <= durationS - LAST_GEL_BEFORE_END; t += GEL_EVERY) times.push(t);
  return times;
}

/** Avant, pendant et après une séance d'entraînement. */
export function sessionFuel(type: SessionType, durationS: number): FuelStep[] {
  const long = durationS >= NEEDS_CARBS;
  const hard = type === "fractionne";
  const easyShort = !long && !hard && type !== "sortie_longue";

  const before = easyShort
    ? ["Rien de spécial : ton repas habituel, fini 2 h avant.", "Si tu as faim, une banane ou une tranche de pain 45 min avant."]
    : [
        "Un repas avec des féculents (pâtes, riz, pain, pommes de terre), 2 à 3 h avant.",
        "Peu de gras et de fibres : ils restent longtemps dans le ventre.",
        hard ? "Pas le ventre plein : 3 h avant si le repas est copieux." : "Une banane ou deux biscuits secs 45 min avant, si tu as faim.",
      ];

  const gels = gelTimes(durationS);
  const during = long
    ? [
        "Emporte de l’eau : quelques gorgées toutes les 15 à 20 min, selon ta soif.",
        `Teste ${gels.length > 1 ? `${gels.length} gels` : "un gel"} ou des pâtes de fruits, le premier vers 40 min : c’est le moment d’essayer, pas le jour de la course.`,
      ]
    : durationS >= 60 * MIN
      ? ["De l’eau si tu as soif. Tes réserves suffisent pour cette durée."]
      : ["Rien à prendre. De l’eau seulement s’il fait chaud."];

  const after = easyShort
    ? ["Bois à ta soif, puis mange ton repas normal.", "Pas besoin de boisson ou de barre de récupération."]
    : [
        "Un vrai repas dans les 2 h : des féculents, plus une source de protéines (œufs, poulet, poisson, lentilles, yaourt).",
        "Si le repas est loin : un verre de lait ou un yaourt, avec un fruit.",
      ];

  return [
    { title: "Avant", tips: before },
    { title: "Pendant", tips: during },
    { title: "Après", tips: after },
  ];
}

const round50 = (ml: number) => Math.round(ml / 50) * 50;

/** Eau à boire dans les heures qui suivent, d'après l'eau perdue estimée par la montre (ml). */
export function drinkAfter(lostMl: number): { from: number; to: number } {
  return { from: round50(lostMl * 1.25), to: round50(lostMl * 1.5) };
}

/** Séance qui demande un vrai repas de récupération : longue ou menée à haute intensité. */
export const isDemanding = (durationS: number, hardPct: number | null) =>
  durationS >= 60 * MIN || (durationS >= 30 * MIN && (hardPct ?? 0) >= 50);

export const RECOVERY_MEALS = [
  "Riz, poulet et légumes, puis un yaourt",
  "Pâtes au thon et à la tomate, puis un fruit",
  "Omelette, pommes de terre et salade",
  "Lentilles, riz et œuf",
];
export const LIGHT_MEALS = ["Ton repas habituel", "Soupe, pain et fromage", "Salade composée avec des œufs"];

/** « 40 min », « 1 h 15 » */
const clock = (s: number) => {
  const min = Math.round(s / MIN);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
};

/** Préparation d'une course, des jours d'avant jusqu'à la récupération. */
export function racePrep(durationS: number): FuelStep[] {
  const loading = durationS >= NEEDS_LOADING;
  const gels = gelTimes(durationS);
  return [
    loading
      ? {
          title: "Les 2 jours d’avant",
          tips: [
            "Augmente la part de féculents à chaque repas, en réduisant un peu le reste. Inutile de te gaver.",
            "Limite les crudités, les légumes secs et les plats gras ou épicés.",
            "Bois régulièrement, sans te forcer. Évite l’alcool.",
          ],
        }
      : {
          title: "La veille",
          tips: [
            "Mange comme d’habitude, avec des féculents au dernier repas.",
            "Pas besoin de manger plus : pour cette durée, tes réserves suffisent.",
            "Évite l’alcool et les plats gras ou épicés.",
          ],
        },
    {
      title: "Avant le départ",
      tips: [
        "Dernier repas 3 h avant : pain ou riz, miel ou confiture, une banane. Café ou thé si tu en as l’habitude.",
        "Course l’après-midi ou le soir : déjeuner de féculents peu gras, puis une petite collation 2 h avant.",
        "Un grand verre d’eau 2 h avant, puis quelques gorgées.",
      ],
    },
    {
      title: "Pendant",
      tips: gels.length
        ? [
            `Un gel à ${gels.map(clock).join(", puis ")}, avec de l’eau.`,
            "Bois quelques gorgées à chaque ravitaillement, selon ta soif. Trop boire est aussi un risque.",
          ]
        : durationS >= 45 * MIN
          ? ["Un peu d’eau au ravitaillement si tu as soif. Pas besoin de gel."]
          : ["Rien à prendre : la course est trop courte pour en avoir besoin."],
    },
    {
      title: "Après",
      tips: [
        "Bois dans l’heure, et mange quelque chose de simple : banane, pain, boisson lactée.",
        "Un vrai repas dans les 2 à 3 h, avec des féculents et des protéines.",
      ],
    },
  ];
}
