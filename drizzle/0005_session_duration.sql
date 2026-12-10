ALTER TABLE "planned_sessions" ADD COLUMN "target_duration_s" integer;--> statement-breakpoint
-- Plans déjà créés : distance convertie en durée à 8:30 /km, à 5 min près, 2 h 15 au plus. Les distances ne bougent pas.
UPDATE "planned_sessions" SET
  "target_duration_s" = CASE
    WHEN "description" LIKE '%4 × 5 min%' THEN 3000
    ELSE LEAST(8100, round(("target_distance_m" * 0.51 / 300)::numeric) * 300)
  END,
  "description" = replace("description", '2 km faciles', '15 min faciles')
WHERE "type" <> 'course' AND "target_distance_m" IS NOT NULL;
