-- CreateEnum
CREATE TYPE "EnquirySource" AS ENUM ('CALL', 'WALK_IN', 'WHATSAPP');

-- CreateEnum
CREATE TYPE "EnquiryStatus" AS ENUM ('NEW', 'TRIAL_BOOKED', 'CONVERTED', 'LOST');

-- CreateEnum
CREATE TYPE "VehicleCostType" AS ENUM ('FUEL', 'SERVICE', 'INSURANCE', 'REPAIR', 'FINE');

-- CreateEnum
CREATE TYPE "TestResult" AS ENUM ('PASSED', 'FAILED');

-- DropIndex
DROP INDEX "invoice_lines_lesson_id_idx";

-- AlterTable
ALTER TABLE "vehicles" ADD COLUMN     "breakdown_count" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "enquiries" (
    "id" TEXT NOT NULL,
    "learner_id" TEXT NOT NULL,
    "source" "EnquirySource" NOT NULL,
    "status" "EnquiryStatus" NOT NULL DEFAULT 'NEW',
    "lost_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "enquiries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_costs" (
    "id" TEXT NOT NULL,
    "vehicle_id" TEXT NOT NULL,
    "type" "VehicleCostType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,
    "note" TEXT,
    "traced_lesson_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "vehicle_costs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "licence_tests" (
    "id" TEXT NOT NULL,
    "learner_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "vehicle_id" TEXT NOT NULL,
    "test_date" TIMESTAMPTZ(3) NOT NULL,
    "attempt_number" INTEGER NOT NULL,
    "result" "TestResult",
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "licence_tests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "share_links" (
    "id" TEXT NOT NULL,
    "learner_id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "share_links_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "enquiries_learner_id_key" ON "enquiries"("learner_id");

-- CreateIndex
CREATE INDEX "enquiries_status_created_at_idx" ON "enquiries"("status", "created_at");

-- CreateIndex
CREATE INDEX "vehicle_costs_vehicle_id_occurred_at_idx" ON "vehicle_costs"("vehicle_id", "occurred_at");

-- CreateIndex
CREATE INDEX "vehicle_costs_traced_lesson_id_idx" ON "vehicle_costs"("traced_lesson_id");

-- CreateIndex
CREATE INDEX "licence_tests_learner_id_test_date_idx" ON "licence_tests"("learner_id", "test_date");

-- CreateIndex
CREATE INDEX "licence_tests_enrollment_id_attempt_number_idx" ON "licence_tests"("enrollment_id", "attempt_number");

-- CreateIndex
CREATE UNIQUE INDEX "share_links_token_key" ON "share_links"("token");

-- CreateIndex
CREATE INDEX "share_links_learner_id_idx" ON "share_links"("learner_id");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_lines_lesson_id_key" ON "invoice_lines"("lesson_id");

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_learner_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "learners"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_costs" ADD CONSTRAINT "vehicle_costs_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_costs" ADD CONSTRAINT "vehicle_costs_traced_lesson_id_fkey" FOREIGN KEY ("traced_lesson_id") REFERENCES "lessons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "licence_tests" ADD CONSTRAINT "licence_tests_learner_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "learners"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "licence_tests" ADD CONSTRAINT "licence_tests_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "licence_tests" ADD CONSTRAINT "licence_tests_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_learner_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "learners"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
