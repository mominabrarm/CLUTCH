-- Enforce invariants and half-open non-overlapping booking windows in Postgres because concurrent requests bypass app checks and Prisma cannot declare GiST exclusion constraints.
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE lessons ADD CONSTRAINT lessons_ends_after_starts CHECK (ends_at > starts_at);

ALTER TABLE enrollments ADD CONSTRAINT enrollments_lessons_remaining_non_negative CHECK (lessons_remaining >= 0);

ALTER TABLE progress_notes ADD CONSTRAINT progress_notes_rating_range CHECK (rating BETWEEN 1 AND 5);

ALTER TABLE lessons ADD CONSTRAINT lessons_no_instructor_overlap EXCLUDE USING gist (instructor_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status IN ('SCHEDULED','COMPLETED','NO_SHOW'));

ALTER TABLE lessons ADD CONSTRAINT lessons_no_vehicle_overlap EXCLUDE USING gist (vehicle_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status IN ('SCHEDULED','COMPLETED','NO_SHOW'));

ALTER TABLE lessons ADD CONSTRAINT lessons_no_learner_overlap EXCLUDE USING gist (learner_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status IN ('SCHEDULED','COMPLETED','NO_SHOW'));
