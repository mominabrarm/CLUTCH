import { prisma } from "@/lib/db";

async function main(): Promise<void> {
  await prisma.$queryRaw`SELECT 1`;
}

main()
  .catch(() => {
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
