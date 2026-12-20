-- Replace fixed MORNING/EVENING shifts with per-instructor work_start and work_end hours
ALTER TABLE "instructors" ADD COLUMN "work_start" TEXT;
ALTER TABLE "instructors" ADD COLUMN "work_end" TEXT;

UPDATE "instructors" AS i
SET
  "work_start" = CASE
    WHEN i."shift" = 'MORNING' THEN COALESCE((SELECT "open_time" FROM "school_profile" ORDER BY "created_at" ASC LIMIT 1), '06:00')
    ELSE COALESCE((SELECT "morning_shift_end" FROM "school_profile" ORDER BY "created_at" ASC LIMIT 1), '13:00')
  END,
  "work_end" = CASE
    WHEN i."shift" = 'MORNING' THEN COALESCE((SELECT "morning_shift_end" FROM "school_profile" ORDER BY "created_at" ASC LIMIT 1), '13:00')
    ELSE COALESCE((SELECT "close_time" FROM "school_profile" ORDER BY "created_at" ASC LIMIT 1), '20:00')
  END;

ALTER TABLE "instructors" ALTER COLUMN "work_start" SET NOT NULL;
ALTER TABLE "instructors" ALTER COLUMN "work_end" SET NOT NULL;

ALTER TABLE "instructors" DROP COLUMN "shift";
DROP TYPE "Shift";

ALTER TABLE "school_profile"
DROP COLUMN "morning_shift_end",
ALTER COLUMN "address" SET DEFAULT 'Pune, Maharashtra',
ALTER COLUMN "phone" SET DEFAULT '020 2567 8900';

-- Enforce work_end > work_start directly in Postgres.
ALTER TABLE "instructors" ADD CONSTRAINT "instructors_work_end_after_start" CHECK ("work_end" > "work_start");
