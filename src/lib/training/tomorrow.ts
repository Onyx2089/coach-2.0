// Texte de la notification du soir : la séance du lendemain, ou repos. Règles fixes, sans IA.
import { sessionName, sessionSize } from "./labels";

type Session = {
  date: string;
  type: Parameters<typeof sessionName>[0]["type"];
  targetDurationS: number | null;
  targetDistanceM: number;
  description: string | null;
  race?: { name: string } | null;
  eve: boolean;
};

export type TomorrowMessage = { title: string; body: string; url: string };

/** `sessions` : toutes les séances du plan (récupération comprise), ou null sans plan. */
export function tomorrowMessage(sessions: Session[] | null, tomorrow: string): TomorrowMessage {
  const planned = (sessions ?? []).filter((s) => s.date === tomorrow);
  if (planned.length === 0) {
    return {
      title: "Demain : repos",
      body: sessions === null ? "Aucun plan en cours." : "Aucune séance prévue au plan.",
      url: "/plan",
    };
  }
  // Entraînement en durée, course en distance.
  const names = planned.map((s) => `${sessionName(s)} ${sessionSize(s.targetDurationS, s.targetDistanceM)}`);
  return {
    title: `Demain : ${names.join(" + ")}`,
    body: planned.map((s) => s.description).filter(Boolean).join(" ") || "Séance prévue au plan.",
    url: "/plan",
  };
}
