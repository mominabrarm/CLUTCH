-- AlterEnum
ALTER TYPE "EnquirySource" ADD VALUE 'WEBSITE';

-- AlterTable
ALTER TABLE "learners" ADD COLUMN     "date_of_birth" DATE,
ADD COLUMN     "llr_number" TEXT,
ADD COLUMN     "preferred_course_id" TEXT;

-- AddForeignKey
ALTER TABLE "learners" ADD CONSTRAINT "learners_preferred_course_id_fkey" FOREIGN KEY ("preferred_course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
