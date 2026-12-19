-- DropForeignKey
ALTER TABLE "enrollments" DROP CONSTRAINT "enrollments_test_vehicle_id_fkey";

-- AlterTable
ALTER TABLE "enrollments" DROP COLUMN "test_date",
DROP COLUMN "test_vehicle_id";
