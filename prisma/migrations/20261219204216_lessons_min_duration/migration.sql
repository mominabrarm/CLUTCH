-- Enforce a 20-minute minimum lesson length directly in Postgres.
ALTER TABLE lessons ADD CONSTRAINT lessons_min_duration CHECK (ends_at - starts_at >= interval '20 minutes');
