import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { ok, withErrors } from "@/lib/http";
import type { KpiRange } from "@/server/analytics/schemas";
import { getKpis } from "@/server/analytics/service";
import { getPublicSchoolProfile } from "@/server/catalog/service";

export const GET = withErrors(async (_req: Request, context: { params: { token: string } }) => {
  const link = await prisma.reportShareLink.findUnique({
    where: { token: context.params.token },
    select: { range: true, expiresAt: true },
  });

  if (!link || link.expiresAt.getTime() < Date.now()) {
    throw new AppError("NOT_FOUND", 404, "This report link is invalid or has expired.");
  }

  const range = (
    link.range === "today" || link.range === "week" || link.range === "month"
      ? link.range
      : "month"
  ) as KpiRange;

  const [school, kpis] = await Promise.all([getPublicSchoolProfile(), getKpis(range)]);

  // Omit private learner names (topDebtors) from public read-only report links.
  return ok({
    schoolName: school.name,
    range,
    generatedAt: new Date().toISOString(),
    expiresAt: link.expiresAt.toISOString(),
    summary: {
      lessonsCount: kpis.lessonsCount,
      totalIncome: kpis.totalIncome,
      duesTotal: kpis.duesTotal,
      firstTryPassRate: kpis.firstTryPassRate,
      enquiryConversion: kpis.enquiryConversion,
      incomeByCourse: kpis.incomeByCourse,
      costPerVehicle: kpis.costPerVehicle,
      instructorHours: kpis.instructorHours,
    },
  });
});
