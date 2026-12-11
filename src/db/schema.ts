// Schéma de la base Coach 2.0 (Supabase / PostgreSQL, via Drizzle).
// Appli mono-utilisateur : pas de table users, `settings` a une seule ligne.
// RLS activée sur toutes les tables, sans policy : l'API REST publique de Supabase (clé anon)
// ne voit rien ; l'appli passe par Postgres avec le rôle propriétaire, non soumis à la RLS.
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  serial,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const runType = pgEnum("run_type", [
  "footing",
  "fractionne",
  "sortie_longue",
  "course",
  "autre",
]);

export const sessionStatus = pgEnum("session_status", [
  "prevu",
  "fait",
  "manque",
]);

export const reportStyle = pgEnum("report_style", [
  "concis",
  "detaille",
  "chiffres",
]);

export const sendStatus = pgEnum("send_status", [
  "en_attente",
  "envoye",
  "echec",
]);

export const coachRole = pgEnum("coach_role", ["user", "assistant"]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
};

/** Séances récupérées depuis l'API personnelle Garmin. */
export const activities = pgTable(
  "activities",
  {
    id: serial("id").primaryKey(),
    garminId: text("garmin_id").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    type: runType("type").notNull().default("autre"),
    name: text("name"),
    distanceM: real("distance_m").notNull(),
    durationS: integer("duration_s").notNull(),
    /** Allure moyenne en secondes par km. */
    avgPaceSPerKm: real("avg_pace_s_per_km"),
    avgHr: smallint("avg_hr"),
    maxHr: smallint("max_hr"),
    elevationGainM: real("elevation_gain_m"),
    avgCadence: smallint("avg_cadence"),
    /** Splits km par km : [{ km, distanceM, durationS, avgHr, elevGainM, elevLossM }]. */
    splits: jsonb("splits"),
    /** Temps passé par zone FC (secondes) : { z1, z2, z3, z4, z5 }. */
    hrZones: jsonb("hr_zones"),
    /** Tracé GPS encodé (format « encoded polyline » de Google, précision 1e-5). */
    polyline: text("polyline"),
    /**
     * Courbes de la séance, sous-échantillonnées (~300 points) :
     * { d: distance m, t: temps s, hr: bpm, v: vitesse m/s, el: altitude m } (tableaux parallèles).
     * `{}` si Garmin n'a pas de détail ; NULL tant que le détail n'a pas été récupéré.
     */
    streams: jsonb("streams"),
    /** Réponse brute de l'API Garmin, pour pouvoir recalculer plus tard. */
    raw: jsonb("raw"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("activities_garmin_id_idx").on(t.garminId),
    index("activities_started_at_idx").on(t.startedAt),
  ],
).enableRLS();

/**
 * Ressenti noté après une séance. Table à part : la synchro Garmin réécrit `activities`.
 * Échelles et conseils dans src/lib/training/feeling.ts.
 */
export const sessionFeedback = pgTable(
  "session_feedback",
  {
    activityId: integer("activity_id")
      .primaryKey()
      .references(() => activities.id, { onDelete: "cascade" }),
    /** 1 = très facile … 5 = très dur. */
    effort: smallint("effort").notNull(),
    /** 0 = aucune, 1 = gêne légère, 2 = douleur. */
    pain: smallint("pain").notNull().default(0),
    painArea: text("pain_area"),
    note: text("note"),
    ...timestamps,
  },
  (t) => [
    check("session_feedback_effort_check", sql`${t.effort} between 1 and 5`),
    check("session_feedback_pain_check", sql`${t.pain} between 0 and 2`),
  ],
).enableRLS();

/** Comptes rendus hebdomadaires générés par Claude. */
export const weeklyReports = pgTable(
  "weekly_reports",
  {
    id: serial("id").primaryKey(),
    /** Lundi de la semaine couverte. */
    weekStart: date("week_start").notNull(),
    /** Stats calculées envoyées à Claude (volume, allures, zones, comparaisons…). */
    stats: jsonb("stats").notNull(),
    summary: text("summary"),
    /** Rapport complet (Markdown). */
    body: text("body").notNull(),
    strengths: jsonb("strengths").$type<string[]>(),
    watchouts: jsonb("watchouts").$type<string[]>(),
    /** Programme proposé pour la semaine suivante. */
    nextWeekPlan: jsonb("next_week_plan"),
    score: smallint("score"),
    model: text("model").notNull(),
    style: reportStyle("style").notNull(),
    generatedAt: timestamp("generated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    sendStatus: sendStatus("send_status").notNull().default("en_attente"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("weekly_reports_week_start_idx").on(t.weekStart)],
).enableRLS();

/** Courses prévues : la principale (`active`) pilote le plan, les autres sont secondaires. */
export const goals = pgTable("goals", {
  id: serial("id").primaryKey(),
  race: text("race").notNull(),
  raceDate: date("race_date").notNull(),
  distanceM: real("distance_m").notNull(),
  targetTimeS: integer("target_time_s"),
  active: boolean("active").notNull().default(true),
  ...timestamps,
}).enableRLS();

/** Plan d'entraînement (12 semaines pour le semi). */
export const trainingPlans = pgTable("training_plans", {
  id: serial("id").primaryKey(),
  goalId: integer("goal_id").references(() => goals.id, {
    onDelete: "set null",
  }),
  name: text("name").notNull(),
  startDate: date("start_date").notNull(),
  weeks: smallint("weeks").notNull().default(12),
  active: boolean("active").notNull().default(true),
  ...timestamps,
}).enableRLS();

/** Séances prévues du plan (grille semaines × jours). */
export const plannedSessions = pgTable(
  "planned_sessions",
  {
    id: serial("id").primaryKey(),
    planId: integer("plan_id")
      .notNull()
      .references(() => trainingPlans.id, { onDelete: "cascade" }),
    week: smallint("week").notNull(),
    /** 1 = lundi … 7 = dimanche. */
    dayOfWeek: smallint("day_of_week").notNull(),
    type: runType("type").notNull(),
    /** Durée prévue (s) : c'est elle qui compte. NULL pour une course. */
    targetDurationS: integer("target_duration_s"),
    /** Distance de la course ; pour un entraînement, simple estimation à la création du plan. */
    targetDistanceM: real("target_distance_m"),
    description: text("description"),
    status: sessionStatus("status").notNull().default("prevu"),
    activityId: integer("activity_id").references(() => activities.id, {
      onDelete: "set null",
    }),
    /** Ajustement proposé par Claude, en attente d'acceptation. */
    proposedChange: jsonb("proposed_change"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("planned_sessions_slot_idx").on(t.planId, t.week, t.dayOfWeek),
  ],
).enableRLS();

/** Réglages (une seule ligne). */
export const settings = pgTable("settings", {
  id: smallint("id").primaryKey().default(1),
  /** Clé API Garmin chiffrée (AES-GCM, clé dans ENCRYPTION_KEY). */
  garminApiKeyEnc: text("garmin_api_key_enc"),
  garminLastSyncAt: timestamp("garmin_last_sync_at", { withTimezone: true }),
  /** Clé API Intervals.icu chiffrée, comme la clé Garmin : envoi des séances à la montre. */
  intervalsApiKeyEnc: text("intervals_api_key_enc"),
  intervalsSyncedAt: timestamp("intervals_synced_at", { withTimezone: true }),
  /** Résultat du dernier envoi, affiché dans Config (« 5 séances à jour », ou l'erreur). */
  intervalsStatus: text("intervals_status"),
  /** 1 = lundi … 7 = dimanche. */
  reportDay: smallint("report_day").notNull().default(1),
  reportHour: smallint("report_hour").notNull().default(7),
  timezone: text("timezone").notNull().default("Europe/Paris"),
  channelEmail: boolean("channel_email").notNull().default(true),
  channelNotification: boolean("channel_notification").notNull().default(false),
  channelNotion: boolean("channel_notion").notNull().default(false),
  reportStyle: reportStyle("report_style").notNull().default("concis"),
  ...timestamps,
}).enableRLS();

/** Records & succès (badges). */
export const achievements = pgTable(
  "achievements",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    /** Condition de déblocage, interprétée par le code. */
    condition: jsonb("condition").notNull(),
    /** Progression entre 0 et 1. */
    progress: real("progress").notNull().default(0),
    unlockedAt: timestamp("unlocked_at", { withTimezone: true }),
    activityId: integer("activity_id").references(() => activities.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (t) => [uniqueIndex("achievements_code_idx").on(t.code)],
).enableRLS();

/** Historique du chat « Coach Claude ». */
export const coachMessages = pgTable(
  "coach_messages",
  {
    id: serial("id").primaryKey(),
    role: coachRole("role").notNull(),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index("coach_messages_created_at_idx").on(t.createdAt)],
).enableRLS();

/** Essais de connexion par adresse IP (empreinte, jamais l'IP brute) : anti-force brute. */
export const loginAttempts = pgTable("login_attempts", {
  /** HMAC-SHA256 de l'IP, voir src/lib/login-limit.ts. */
  ipHash: text("ip_hash").primaryKey(),
  count: integer("count").notNull(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
}).enableRLS();

/**
 * Appareils abonnés aux notifications (Web Push) : un par navigateur ou application installée.
 * `endpoint` est l'adresse du service de notification du navigateur, `p256dh` et `auth` ses clés de chiffrement.
 */
export const pushSubscriptions = pgTable("push_subscriptions", {
  endpoint: text("endpoint").primaryKey(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  ...timestamps,
}).enableRLS();
