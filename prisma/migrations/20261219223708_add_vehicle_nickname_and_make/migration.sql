-- AlterTable
ALTER TABLE "vehicles" ADD COLUMN     "make_model" TEXT,
ADD COLUMN     "nickname" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_nickname_key" ON "vehicles"("nickname");
