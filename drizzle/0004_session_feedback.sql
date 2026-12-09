CREATE TABLE "session_feedback" (
	"activity_id" integer PRIMARY KEY NOT NULL,
	"effort" smallint NOT NULL,
	"pain" smallint DEFAULT 0 NOT NULL,
	"pain_area" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_feedback_effort_check" CHECK ("session_feedback"."effort" between 1 and 5),
	CONSTRAINT "session_feedback_pain_check" CHECK ("session_feedback"."pain" between 0 and 2)
);
--> statement-breakpoint
ALTER TABLE "session_feedback" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "session_feedback" ADD CONSTRAINT "session_feedback_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE cascade ON UPDATE no action;