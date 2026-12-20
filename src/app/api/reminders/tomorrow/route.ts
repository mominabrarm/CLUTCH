import { requireSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { ok, withErrors } from "@/lib/http";

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const GET = withErrors(async () => {
  await requireSession(["OWNER", "STAFF"]);
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const start = new Date(
    Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate() + 1) - IST_OFFSET_MS
  );
  const end = new Date(start.getTime() + DAY_MS);

  const lessons = await prisma.lesson.findMany({
    where: {
      status: "SCHEDULED",
      startsAt: { gte: start, lt: end },
    },
    include: {
      learner: { select: { name: true, phone: true } },
      instructor: { select: { name: true } },
      vehicle: { select: { registration: true, nickname: true, makeModel: true } },
    },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
  });

  return ok({
    date: start.toISOString(),
    items: lessons.map((lesson) => ({
      id: lesson.id,
      learnerId: lesson.learnerId,
      learnerName: lesson.learner.name,
      learnerPhone: lesson.learner.phone,
      instructorName: lesson.instructor.name,
      vehicleName: lesson.vehicle.nickname ?? lesson.vehicle.registration,
      vehicleRegistration: lesson.vehicle.registration,
      makeModel: lesson.vehicle.makeModel,
      startsAt: lesson.startsAt.toISOString(),
      endsAt: lesson.endsAt.toISOString(),
      pickupAddress: lesson.pickupAddress,
      remindedAt: lesson.remindedAt ? lesson.remindedAt.toISOString() : null,
    })),
  });
});
