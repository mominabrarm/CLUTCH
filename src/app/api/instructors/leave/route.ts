import { requireSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { ok, withErrors } from "@/lib/http";
import { getSchoolScheduleSettings } from "@/server/catalog/service";

const IST_OFFSET_MS = 330 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

function toIstDateString(date: Date): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const day = String(ist.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseHhmmToMinutes(value: string): number {
  const [hoursStr, minutesStr] = value.split(":");
  return Number(hoursStr) * 60 + Number(minutesStr);
}

function getInstructorWindowMs(
  startsAt: Date,
  workStart: string,
  workEnd: string,
  openTime: string,
  closeTime: string
) {
  const startIst = new Date(startsAt.getTime() + IST_OFFSET_MS);
  const dayMidnightUtcMs =
    Date.UTC(startIst.getUTCFullYear(), startIst.getUTCMonth(), startIst.getUTCDate(), 0, 0, 0) -
    IST_OFFSET_MS;
  const openMs = dayMidnightUtcMs + parseHhmmToMinutes(openTime) * MINUTE_MS;
  const closeMs = dayMidnightUtcMs + parseHhmmToMinutes(closeTime) * MINUTE_MS;
  return {
    instStartMs: Math.max(openMs, dayMidnightUtcMs + parseHhmmToMinutes(workStart) * MINUTE_MS),
    instEndMs: Math.min(closeMs, dayMidnightUtcMs + parseHhmmToMinutes(workEnd) * MINUTE_MS),
  };
}

export const GET = withErrors(async () => {
  const session = await requireSession(["OWNER", "STAFF", "INSTRUCTOR"]);

  const [leaves, schedule, instructors, upcomingLessons] = await Promise.all([
    prisma.instructorLeave.findMany({
      where: session.role === "INSTRUCTOR" && session.instructorId
        ? { instructorId: session.instructorId }
        : undefined,
      include: { instructor: { select: { name: true } } },
      orderBy: [{ fromDate: "asc" }, { createdAt: "desc" }],
    }),
    getSchoolScheduleSettings(prisma),
    prisma.instructor.findMany({
      where: { status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, gender: true, workStart: true, workEnd: true },
    }),
    prisma.lesson.findMany({
      where: {
        status: "SCHEDULED",
        endsAt: { gt: new Date() },
      },
      include: {
        learner: { select: { name: true, phone: true, prefersWomanInstructor: true } },
        instructor: { select: { name: true } },
        vehicle: { select: { registration: true, nickname: true, makeModel: true } },
      },
      orderBy: { startsAt: "asc" },
    }),
  ]);

  const leavesByInstructor = new Map<string, typeof leaves>();
  for (const leave of leaves) {
    const list = leavesByInstructor.get(leave.instructorId) ?? [];
    list.push(leave);
    leavesByInstructor.set(leave.instructorId, list);
  }

  const affectedLessons = upcomingLessons.filter((lesson) => {
    const dateKey = toIstDateString(lesson.startsAt);
    const dateMs = new Date(`${dateKey}T00:00:00.000Z`).getTime();
    return (leavesByInstructor.get(lesson.instructorId) ?? []).some(
      (leave) => leave.fromDate.getTime() <= dateMs && leave.toDate.getTime() >= dateMs
    );
  });

  let busyLessons: Array<{ instructorId: string; startsAt: Date; endsAt: Date }> = [];
  if (affectedLessons.length > 0) {
    const minStart = affectedLessons[0]!.startsAt;
    const maxEnd = new Date(
      Math.max(...affectedLessons.map((lesson) => lesson.endsAt.getTime()))
    );
    busyLessons = await prisma.lesson.findMany({
      where: {
        status: { in: ["SCHEDULED", "COMPLETED", "NO_SHOW"] },
        startsAt: { lt: maxEnd },
        endsAt: { gt: minStart },
      },
      select: { instructorId: true, startsAt: true, endsAt: true },
    });
  }

  const allLeaves =
    session.role === "INSTRUCTOR"
      ? await prisma.instructorLeave.findMany({
          select: { instructorId: true, fromDate: true, toDate: true },
        })
      : leaves.map((l) => ({
          instructorId: l.instructorId,
          fromDate: l.fromDate,
          toDate: l.toDate,
        }));

  const serializedAffected = affectedLessons.map((lesson) => {
    const dateKey = toIstDateString(lesson.startsAt);
    const dateMs = new Date(`${dateKey}T00:00:00.000Z`).getTime();
    const startMs = lesson.startsAt.getTime();
    const endMs = lesson.endsAt.getTime();

    const freeInstructors = instructors
      .filter((inst) => {
        if (inst.id === lesson.instructorId) return false;
        if (lesson.learner.prefersWomanInstructor && inst.gender !== "FEMALE") return false;
        const onLeave = allLeaves.some(
          (l) =>
            l.instructorId === inst.id &&
            l.fromDate.getTime() <= dateMs &&
            l.toDate.getTime() >= dateMs
        );
        if (onLeave) return false;
        const { instStartMs, instEndMs } = getInstructorWindowMs(
          lesson.startsAt,
          inst.workStart,
          inst.workEnd,
          schedule.openTime,
          schedule.closeTime
        );
        if (startMs < instStartMs || endMs > instEndMs) return false;
        const busy = busyLessons.some(
          (b) =>
            b.instructorId === inst.id &&
            b.startsAt.getTime() < endMs &&
            b.endsAt.getTime() > startMs
        );
        return !busy;
      })
      .map((inst) => ({ id: inst.id, name: inst.name, gender: inst.gender }));

    return {
      id: lesson.id,
      learnerId: lesson.learnerId,
      learnerName: lesson.learner.name,
      instructorId: lesson.instructorId,
      instructorName: lesson.instructor.name,
      vehicleId: lesson.vehicleId,
      vehicleName: lesson.vehicle.nickname ?? lesson.vehicle.registration,
      vehicleRegistration: lesson.vehicle.registration,
      makeModel: lesson.vehicle.makeModel,
      startsAt: lesson.startsAt.toISOString(),
      endsAt: lesson.endsAt.toISOString(),
      freeInstructors,
    };
  });

  return ok({
    leaves: leaves.map((leave) => ({
      id: leave.id,
      instructorId: leave.instructorId,
      instructorName: leave.instructor.name,
      fromDate: leave.fromDate.toISOString().slice(0, 10),
      toDate: leave.toDate.toISOString().slice(0, 10),
      reason: leave.reason,
      createdAt: leave.createdAt.toISOString(),
    })),
    affectedLessons: serializedAffected,
  });
});
