import { Prisma } from "@prisma/client";
import { requireSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { ok, withErrors } from "@/lib/http";
import { calculateInstructorPay } from "@/lib/instructor-pay";

const IST_OFFSET_MS = 330 * 60 * 1000;

function getIstMonthBounds(monthOffset: 0 | -1): { label: string; start: Date; end: Date } {
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const year = nowIst.getUTCFullYear();
  const month = nowIst.getUTCMonth() + monthOffset;
  const start = new Date(Date.UTC(year, month, 1) - IST_OFFSET_MS);
  const end = new Date(Date.UTC(year, month + 1, 1) - IST_OFFSET_MS);
  const label = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(start);
  return { label, start, end };
}

async function buildMonthPay(monthOffset: 0 | -1) {
  const bounds = getIstMonthBounds(monthOffset);
  const [instructors, lessons] = await Promise.all([
    prisma.instructor.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, hourlyRate: true, status: true },
    }),
    prisma.lesson.findMany({
      where: {
        status: { in: ["COMPLETED", "NO_SHOW"] },
        startsAt: { gte: bounds.start, lt: bounds.end },
      },
      select: {
        instructorId: true,
        startsAt: true,
        endsAt: true,
        status: true,
      },
    }),
  ]);

  const lessonsByInstructor = new Map<string, typeof lessons>();
  for (const lesson of lessons) {
    const list = lessonsByInstructor.get(lesson.instructorId) ?? [];
    list.push(lesson);
    lessonsByInstructor.set(lesson.instructorId, list);
  }

  let totalPay = new Prisma.Decimal("0");
  let totalHours = 0;

  const items = instructors.map((instructor) => {
    const calc = calculateInstructorPay(
      lessonsByInstructor.get(instructor.id) ?? [],
      instructor.hourlyRate
    );
    totalPay = totalPay.plus(new Prisma.Decimal(calc.pay));
    totalHours += calc.hours;
    return {
      instructorId: instructor.id,
      name: instructor.name,
      status: instructor.status,
      ...calc,
    };
  });

  return {
    label: bounds.label,
    start: bounds.start.toISOString(),
    end: bounds.end.toISOString(),
    items,
    totalHours: Math.round(totalHours * 100) / 100,
    totalPay: totalPay.toFixed(2),
  };
}

export const GET = withErrors(async () => {
  await requireSession(["OWNER"]);
  const [thisMonth, lastMonth] = await Promise.all([buildMonthPay(0), buildMonthPay(-1)]);
  return ok({ thisMonth, lastMonth });
});
