-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('ID_PROOF', 'ADDRESS_PROOF', 'PHOTO');

-- DropIndex
DROP INDEX "enquiries_learner_id_key";

-- AlterTable
ALTER TABLE "enquiries" ADD COLUMN     "interested_course_name" TEXT;

-- AlterTable
ALTER TABLE "enrollments" ADD COLUMN     "signature_data_url" TEXT,
ADD COLUMN     "signed_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "instructors" ADD COLUMN     "hourly_rate" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "lessons" ADD COLUMN     "reminded_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "instructor_leaves" (
    "id" TEXT NOT NULL,
    "instructor_id" TEXT NOT NULL,
    "from_date" DATE NOT NULL,
    "to_date" DATE NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "instructor_leaves_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learner_documents" (
    "id" TEXT NOT NULL,
    "learner_id" TEXT NOT NULL,
    "type" "DocumentType" NOT NULL,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "uploaded_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learner_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practice_attempts" (
    "id" TEXT NOT NULL,
    "learner_id" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "total" INTEGER NOT NULL DEFAULT 15,
    "passed" BOOLEAN NOT NULL,
    "answers" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "practice_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_share_links" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "range" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "report_share_links_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "instructor_leaves_instructor_id_from_date_to_date_idx" ON "instructor_leaves"("instructor_id", "from_date", "to_date");

-- CreateIndex
CREATE INDEX "learner_documents_learner_id_idx" ON "learner_documents"("learner_id");

-- CreateIndex
CREATE UNIQUE INDEX "learner_documents_learner_id_type_key" ON "learner_documents"("learner_id", "type");

-- CreateIndex
CREATE INDEX "practice_attempts_learner_id_created_at_idx" ON "practice_attempts"("learner_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "report_share_links_token_key" ON "report_share_links"("token");

-- CreateIndex
CREATE INDEX "report_share_links_expires_at_idx" ON "report_share_links"("expires_at");

-- CreateIndex
CREATE INDEX "enquiries_learner_id_idx" ON "enquiries"("learner_id");

-- AddForeignKey
ALTER TABLE "instructor_leaves" ADD CONSTRAINT "instructor_leaves_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "instructors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learner_documents" ADD CONSTRAINT "learner_documents_learner_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "learners"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learner_documents" ADD CONSTRAINT "learner_documents_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_attempts" ADD CONSTRAINT "practice_attempts_learner_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "learners"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Enforce domain invariants directly in Postgres
ALTER TABLE "learner_documents"
  ADD CONSTRAINT "learner_documents_size_check" CHECK (octet_length("bytes") > 0 AND octet_length("bytes") <= 2097152),
  ADD CONSTRAINT "learner_documents_mime_check" CHECK ("mime_type" IN ('image/jpeg', 'image/png', 'application/pdf'));

ALTER TABLE "practice_attempts"
  ADD CONSTRAINT "practice_attempts_score_check" CHECK ("total" > 0 AND "score" >= 0 AND "score" <= "total");

ALTER TABLE "instructor_leaves"
  ADD CONSTRAINT "instructor_leaves_date_range_check" CHECK ("to_date" >= "from_date");

ALTER TABLE "instructors"
  ADD CONSTRAINT "instructors_hourly_rate_non_negative" CHECK ("hourly_rate" >= 0);

ALTER TABLE "report_share_links"
  ADD CONSTRAINT "report_share_links_range_check" CHECK ("range" IN ('today', 'week', 'month'));
