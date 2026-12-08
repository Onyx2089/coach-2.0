// Données d'exemple du Dashboard (reprises de la maquette Main.dc.html).
// À remplacer par des requêtes sur la base quand la synchro Garmin sera branchée.

export type RunType = "footing" | "fractionne" | "sortie_longue" | "course" | "autre";

export type DashboardRun = {
  startedAt: Date;
  type: RunType;
  distanceM: number;
  durationS: number;
  avgPaceSPerKm: number;
  avgHr: number;
};

export type DashboardData = {
  isSample: boolean;
  week: { number: number; start: Date; end: Date };
  garmin: { connected: boolean; lastSyncAt: Date };
  kpis: {
    distanceM: number;
    distanceDeltaPct: number;
    sessionsDone: number;
    sessionsPlanned: number;
    durationS: number;
    durationDeltaS: number;
    avgPaceSPerKm: number;
    paceDeltaSPerKm: number;
  };
  /** Volume des 8 dernières semaines, de la plus ancienne à la semaine en cours. */
  volume: { label: string; km: number }[];
  report: { summary: string; strengths: string[]; watchouts: string[] };
  goal: {
    race: string;
    raceDate: Date | null;
    targetTimeS: number | null;
    currentWeek: number;
    totalWeeks: number;
  };
  runs: DashboardRun[];
};

const d = (iso: string) => new Date(iso);

export const sampleDashboard: DashboardData = {
  isSample: true,
  week: { number: 49, start: d("2026-11-30T00:00:00+01:00"), end: d("2026-12-06T23:59:59+01:00") },
  garmin: { connected: true, lastSyncAt: d("2026-12-07T05:00:00+01:00") },
  kpis: {
    distanceM: 32_400,
    distanceDeltaPct: 8,
    sessionsDone: 4,
    sessionsPlanned: 4,
    durationS: 11_100,
    durationDeltaS: 12 * 60,
    avgPaceSPerKm: 342,
    paceDeltaSPerKm: -6,
  },
  volume: [
    { label: "S-7", km: 18 },
    { label: "S-6", km: 22 },
    { label: "S-5", km: 20 },
    { label: "S-4", km: 25 },
    { label: "S-3", km: 19 },
    { label: "S-2", km: 27 },
    { label: "S-1", km: 30 },
    { label: "S-0", km: 32.4 },
  ],
  report: {
    summary: "4 sorties sur 4, volume +8 %. Sortie longue stable : l'endurance monte.",
    strengths: ["Footings bien en zone 2"],
    watchouts: ["Fractionné trop rapide en fin de séance"],
  },
  goal: { race: "Semi-marathon", raceDate: null, targetTimeS: null, currentWeek: 6, totalWeeks: 12 },
  runs: [
    { startedAt: d("2026-12-01T18:30:00+01:00"), type: "footing", distanceM: 7_200, durationS: 42 * 60, avgPaceSPerKm: 350, avgHr: 142 },
    { startedAt: d("2026-12-03T18:30:00+01:00"), type: "fractionne", distanceM: 8_000, durationS: 44 * 60, avgPaceSPerKm: 330, avgHr: 158 },
    { startedAt: d("2026-12-05T10:00:00+01:00"), type: "footing", distanceM: 3_200, durationS: 19 * 60, avgPaceSPerKm: 356, avgHr: 139 },
    { startedAt: d("2026-12-06T09:30:00+01:00"), type: "sortie_longue", distanceM: 14_000, durationS: 80 * 60, avgPaceSPerKm: 343, avgHr: 148 },
  ],
};
