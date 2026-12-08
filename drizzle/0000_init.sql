CREATE TYPE "public"."coach_role" AS ENUM('user', 'assistant');--> statement-breakpoint
CREATE TYPE "public"."report_style" AS ENUM('concis', 'detaille', 'chiffres');--> statement-breakpoint
CREATE TYPE "public"."run_type" AS ENUM('footing', 'fractionne', 'sortie_longue', 'course', 'autre');--> statement-breakpoint
CREATE TYPE "public"."send_status" AS ENUM('en_attente', 'envoye', 'echec');--> statement-breakpoint
CREATE TYPE "public"."session_status" AS ENUM('prevu', 'fait', 'manque');--> statement-breakpoint
CREATE TABLE "achievements" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"condition" jsonb NOT NULL,
	"progress" real DEFAULT 0 NOT NULL,
	"unlocked_at" timestamp with time zone,
	"activity_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "activities" (
	"id" serial PRIMARY KEY NOT NULL,
	"garmin_id" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"type" "run_type" DEFAULT 'autre' NOT NULL,
	"name" text,
	"distance_m" real NOT NULL,
	"duration_s" integer NOT NULL,
	"avg_pace_s_per_km" real,
	"avg_hr" smallint,
	"max_hr" smallint,
	"elevation_gain_m" real,
	"avg_cadence" smallint,
	"splits" jsonb,
	"hr_zones" jsonb,
	"polyline" text,
	"raw" jsonb,
	"claude_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coach_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"role" "coach_role" NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goals" (
	"id" serial PRIMARY KEY NOT NULL,
	"race" text NOT NULL,
	"race_date" date NOT NULL,
	"distance_m" real NOT NULL,
	"target_time_s" integer,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "planned_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"plan_id" integer NOT NULL,
	"week" smallint NOT NULL,
	"day_of_week" smallint NOT NULL,
	"type" "run_type" NOT NULL,
	"target_distance_m" real,
	"description" text,
	"status" "session_status" DEFAULT 'prevu' NOT NULL,
	"activity_id" integer,
	"proposed_change" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"garmin_api_key_enc" text,
	"garmin_last_sync_at" timestamp with time zone,
	"report_day" smallint DEFAULT 1 NOT NULL,
	"report_hour" smallint DEFAULT 7 NOT NULL,
	"timezone" text DEFAULT 'Europe/Paris' NOT NULL,
	"channel_email" boolean DEFAULT true NOT NULL,
	"channel_notification" boolean DEFAULT false NOT NULL,
	"channel_notion" boolean DEFAULT false NOT NULL,
	"report_style" "report_style" DEFAULT 'concis' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "training_plans" (
	"id" serial PRIMARY KEY NOT NULL,
	"goal_id" integer,
	"name" text NOT NULL,
	"start_date" date NOT NULL,
	"weeks" smallint DEFAULT 12 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "weekly_reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"week_start" date NOT NULL,
	"stats" jsonb NOT NULL,
	"summary" text,
	"body" text NOT NULL,
	"strengths" jsonb,
	"watchouts" jsonb,
	"next_week_plan" jsonb,
	"score" smallint,
	"model" text NOT NULL,
	"style" "report_style" NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"send_status" "send_status" DEFAULT 'en_attente' NOT NULL,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "achievements" ADD CONSTRAINT "achievements_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planned_sessions" ADD CONSTRAINT "planned_sessions_plan_id_training_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."training_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planned_sessions" ADD CONSTRAINT "planned_sessions_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_plans" ADD CONSTRAINT "training_plans_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "achievements_code_idx" ON "achievements" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "activities_garmin_id_idx" ON "activities" USING btree ("garmin_id");--> statement-breakpoint
CREATE INDEX "activities_started_at_idx" ON "activities" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "coach_messages_created_at_idx" ON "coach_messages" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "planned_sessions_slot_idx" ON "planned_sessions" USING btree ("plan_id","week","day_of_week");--> statement-breakpoint
CREATE UNIQUE INDEX "weekly_reports_week_start_idx" ON "weekly_reports" USING btree ("week_start");