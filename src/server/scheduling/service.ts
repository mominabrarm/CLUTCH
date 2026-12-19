import { Prisma, Shift, VehicleType } from "@prisma/client";
import type { Session } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { getSchoolScheduleSettings, type SchoolScheduleSettings } from "@/server/catalog/service";
import { markTrialBooked } from "@/server/enquiries/service";
import type {
  BookLessonInput,
  LessonsQueryInput,
  MoveLessonInput,
  SlotsQueryInput,
} from "@/server/scheduling/schemas";

const IST_OFFSET_MS = 330 * 60 * 1000;
const THREE_HOURS_MS = 3 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const MAX_OVERLAP_SUGGESTIONS = 3;

const TRIAL_MINUTES: Record<VehicleType, number> = {
  CAR: 45,
  SCOOTER: 30,
};

type OverlapResource = "instructor" | "vehicle" | "learner";

type OverlapCandidate = {
  excludeLessonId?: string;
  instructorId: string;
  vehicleId: string;
  learnerId: string;
  startsAt: Date;
  endsAt: Date;
};

const RESOURCE_FILTER: Record<OverlapResource, (c: OverlapCandidate) => Prisma.LessonWhereInput> = {
  instructor: (c) => ({ instructorId: c.instructorId }),
  vehicle: (c) => ({ vehicleId: c.vehicleId }),
  learner: (c) => ({ learnerId: c.learnerId }),
};

type SlotDto = {
  startsAt: string;
  endsAt: string;
  instructorId: string;
  instructorName: string;
  vehicleId: string;
  vehicleRegistration: string;
};

export type LessonDto = {
  id: string;
  learnerId: string;
  learnerName: string;
  enrollmentId: string | null;
  instructorId: string;
  instructorName: string;
  vehicleId: string;
  vehicleRegistration: string;
  startsAt: string;
  endsAt: string;
  status: string;
  isTrial: boolean;
  isExtra: boolean;
  chargeAmount: string;
  pickupAddress: string | null;
  lessonNumber: number | null;
  lessonCount: number | null;
};

type LessonWithRelations = Prisma.LessonGetPayload<{
  include: {
    learner: { select: { name: true } };
    instructor: { select: { name: true } };
    vehicle: { select: { registration: true } };
    enrollment: { include: { course: { select: { lessonCount: true } } } };
  };
}>;

const lessonInclude = {
  learner: { select: { name: true } },
  instructor: { select: { name: true } },
  vehicle: { select: { registration: true } },
  enrollment: { include: { course: { select: { lessonCount: true } } } },
} satisfies Prisma.LessonInclude;

type OverlapSuggestion = {
  startsAt: string;
  instructorId: string;
  instructorName: string;
  vehicleId: string;
  vehicleRegistration: string;
};

function formatIstClock(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  })
    .format(date)
    .replace(/[\s\u202f]+(am|pm)$/i, (_, period: string) => ` ${period.toUpperCase()}`);
}

function formatOverlapMessage(
  resource: OverlapResource,
  clashing: {
    startsAt: Date;
    endsAt: Date;
    instructor: { name: string };
    vehicle: { registration: string };
    learner: { name: string };
  } | null,
  fallback: OverlapCandidate
): string {
  const startsAt = clashing?.startsAt ?? fallback.startsAt;
  const endsAt = clashing?.endsAt ?? fallback.endsAt;
  const startLabel = formatIstClock(startsAt);
  const endLabel = formatIstClock(endsAt);
  const [startTime, startPeriod] = startLabel.split(" ");
  const [, endPeriod] = endLabel.split(" ");
  const rangeText =
    startPeriod && startPeriod === endPeriod
      ? `${startTime} to ${endLabel}`
      : `${startLabel} to ${endLabel}`;

  if (resource === "instructor") {
    const name = clashing?.instructor.name ?? "This instructor";
    return `${name} is already teaching from ${rangeText} IST.`;
  }
  if (resource === "vehicle") {
    const reg = clashing?.vehicle.registration ?? "This vehicle";
    return `${reg} is already booked from ${rangeText} IST.`;
  }
  const learnerName = clashing?.learner.name ?? "This learner";
  return `${learnerName} already has a lesson from ${rangeText} IST.`;
}

function parseHhmmToMinutes(value: string): number {
  const [hourStr, minuteStr] = value.split(":");
  return Number(hourStr) * 60 + Number(minuteStr);
}

function getScheduleBounds(schedule: SchoolScheduleSettings): {
  openMinutes: number;
  closeMinutes: number;
  stepMinutes: number;
  shifts: Record<Shift, { start: number; end: number }>;
} {
  const openMinutes = parseHhmmToMinutes(schedule.openTime);
  const closeMinutes = parseHhmmToMinutes(schedule.closeTime);
  const rawMorningEnd = parseHhmmToMinutes(schedule.morningShiftEnd);
  const morningEnd = Math.min(Math.max(rawMorningEnd, openMinutes), closeMinutes);
  return {
    openMinutes,
    closeMinutes,
    stepMinutes: schedule.slotStepMinutes,
    shifts: {
      MORNING: { start: openMinutes, end: morningEnd },
      EVENING: { start: morningEnd, end: closeMinutes },
    },
  };
}

function toIstDateString(date: Date): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const day = String(ist.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function istDateBoundsUtc(dateStr: string): { dayMidnightUtcMs: number } {
  const [yStr, mStr, dStr] = dateStr.split("-");
  const year = Number(yStr);
  const month = Number(mStr) - 1;
  const day = Number(dStr);
  return { dayMidnightUtcMs: Date.UTC(year, month, day, 0, 0, 0) - IST_OFFSET_MS };
}

function isWithinShiftIST(
  startsAt: Date,
  endsAt: Date,
  shift: Shift,
  schedule: SchoolScheduleSettings
): boolean {
  const startIst = new Date(startsAt.getTime() + IST_OFFSET_MS);
  const dayMidnightUtcMs =
    Date.UTC(startIst.getUTCFullYear(), startIst.getUTCMonth(), startIst.getUTCDate(), 0, 0, 0) -
    IST_OFFSET_MS;
  const bounds = getScheduleBounds(schedule);
  const { start, end } = bounds.shifts[shift];
  const openMs = dayMidnightUtcMs + bounds.openMinutes * MINUTE_MS;
  const closeMs = dayMidnightUtcMs + bounds.closeMinutes * MINUTE_MS;
  const shiftStartMs = Math.max(openMs, dayMidnightUtcMs + start * MINUTE_MS);
  const shiftEndMs = Math.min(closeMs, dayMidnightUtcMs + end * MINUTE_MS);
  return startsAt.getTime() >= shiftStartMs && endsAt.getTime() <= shiftEndMs;
}

function parseQueryBound(value: string, edge: "start" | "end"): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const offset = edge === "start" ? "T00:00:00.000+05:30" : "T23:59:59.999+05:30";
    return new Date(`${value}${offset}`);
  }
  return new Date(value);
}

function hasOverlap(
  windows: { startsAt: Date; endsAt: Date }[],
  startMs: number,
  endMs: number
): boolean {
  return windows.some((w) => w.startsAt.getTime() < endMs && w.endsAt.getTime() > startMs);
}

function extractOverlapResource(error: unknown): OverlapResource | null {
  const message = error instanceof Error ? error.message : "";
  const isRaw23P01 =
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2010" &&
    typeof error.meta?.code === "string" &&
    error.meta.code === "23P01";
  if (!message.includes("23P01") && !isRaw23P01) {
    return null;
  }
  if (message.includes("lessons_no_vehicle_overlap")) return "vehicle";
  if (message.includes("lessons_no_learner_overlap")) return "learner";
  return "instructor";
}

function toOverlapSuggestion(slot: SlotDto): OverlapSuggestion {
  return {
    startsAt: slot.startsAt,
    instructorId: slot.instructorId,
    instructorName: slot.instructorName,
    vehicleId: slot.vehicleId,
    vehicleRegistration: slot.vehicleRegistration,
  };
}

function pickPreferredSlot(group: SlotDto[], preferredVehicleId: string): SlotDto | undefined {
  return group.find((slot) => slot.vehicleId === preferredVehicleId) ?? group[0];
}

async function findOverlapSuggestions(candidate: OverlapCandidate): Promise<OverlapSuggestion[]> {
  try {
    const freeSlots = await findFreeSlotsForLearnerDate({
      learnerId: candidate.learnerId,
      dateStr: toIstDateString(candidate.startsAt),
      excludeLessonId: candidate.excludeLessonId,
    });
    if (!freeSlots || freeSlots.length === 0) {
      return [];
    }

    const candidateStartMs = candidate.startsAt.getTime();
    const suggestions: OverlapSuggestion[] = [];

    const sameInstructorByTime = new Map<string, SlotDto[]>();
    for (const slot of freeSlots) {
      if (
        slot.instructorId !== candidate.instructorId ||
        new Date(slot.startsAt).getTime() <= candidateStartMs
      ) {
        continue;
      }
      const group = sameInstructorByTime.get(slot.startsAt) ?? [];
      group.push(slot);
      sameInstructorByTime.set(slot.startsAt, group);
    }

    for (const group of sameInstructorByTime.values()) {
      if (suggestions.length >= MAX_OVERLAP_SUGGESTIONS) break;
      const chosen = pickPreferredSlot(group, candidate.vehicleId);
      if (chosen) {
        suggestions.push(toOverlapSuggestion(chosen));
      }
    }

    if (suggestions.length < MAX_OVERLAP_SUGGESTIONS) {
      const otherInstructorsAtTime = new Map<string, SlotDto[]>();
      for (const slot of freeSlots) {
        if (
          new Date(slot.startsAt).getTime() !== candidateStartMs ||
          slot.instructorId === candidate.instructorId
        ) {
          continue;
        }
        const group = otherInstructorsAtTime.get(slot.instructorId) ?? [];
        group.push(slot);
        otherInstructorsAtTime.set(slot.instructorId, group);
      }

      const sortedGroups = Array.from(otherInstructorsAtTime.values()).sort((a, b) =>
        (a[0]?.instructorName ?? "").localeCompare(b[0]?.instructorName ?? "")
      );

      for (const group of sortedGroups) {
        if (suggestions.length >= MAX_OVERLAP_SUGGESTIONS) break;
        const chosen = pickPreferredSlot(group, candidate.vehicleId);
        if (chosen) {
          suggestions.push(toOverlapSuggestion(chosen));
        }
      }
    }

    return suggestions;
  } catch {
    return [];
  }
}

// Query the clashing lesson outside the aborted transaction so Postgres 25P02 is avoided and the 409 body names the conflict.
async function throwMappedOverlapError(
  error: unknown,
  candidate: OverlapCandidate
): Promise<never> {
  const resource = extractOverlapResource(error);
  if (!resource) {
    throw error;
  }

  const [clashing, suggestions] = await Promise.all([
    prisma.lesson.findFirst({
      where: {
        ...(candidate.excludeLessonId ? { id: { not: candidate.excludeLessonId } } : {}),
        status: { in: ["SCHEDULED", "COMPLETED", "NO_SHOW"] },
        startsAt: { lt: candidate.endsAt },
        endsAt: { gt: candidate.startsAt },
        ...RESOURCE_FILTER[resource](candidate),
      },
      orderBy: { startsAt: "asc" },
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        instructor: { select: { name: true } },
        vehicle: { select: { registration: true } },
        learner: { select: { name: true } },
      },
    }),
    findOverlapSuggestions(candidate),
  ]);

  throw new AppError("LESSON_OVERLAP", 409, formatOverlapMessage(resource, clashing, candidate), {
    resource,
    clashingLessonId: clashing?.id ?? null,
    startsAt: (clashing?.startsAt ?? candidate.startsAt).toISOString(),
    endsAt: (clashing?.endsAt ?? candidate.endsAt).toISOString(),
    suggestions,
  });
}

async function formatLessons(lessons: LessonWithRelations[]): Promise<LessonDto[]> {
  const enrollmentIds = Array.from(
    new Set(lessons.map((l) => l.enrollmentId).filter((id): id is string => id !== null))
  );

  const ordinalByLessonId = new Map<string, number>();
  if (enrollmentIds.length > 0) {
    const countedLessons = await prisma.lesson.findMany({
      where: {
        enrollmentId: { in: enrollmentIds },
        isExtra: false,
        status: { in: ["SCHEDULED", "COMPLETED", "NO_SHOW", "CANCELLED_LATE"] },
      },
      orderBy: [{ startsAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      select: { id: true, enrollmentId: true },
    });

    const countByEnrollment = new Map<string, number>();
    for (const item of countedLessons) {
      if (!item.enrollmentId) continue;
      const next = (countByEnrollment.get(item.enrollmentId) ?? 0) + 1;
      countByEnrollment.set(item.enrollmentId, next);
      ordinalByLessonId.set(item.id, next);
    }
  }

  return lessons.map((lesson) => {
    const lessonCount =
      lesson.isTrial || !lesson.enrollment ? null : lesson.enrollment.course.lessonCount;
    const isCounted =
      !lesson.isTrial &&
      !lesson.isExtra &&
      lesson.enrollmentId !== null &&
      lesson.status !== "CANCELLED_FREE";
    const lessonNumber = isCounted ? (ordinalByLessonId.get(lesson.id) ?? null) : null;

    return {
      id: lesson.id,
      learnerId: lesson.learnerId,
      learnerName: lesson.learner.name,
      enrollmentId: lesson.enrollmentId,
      instructorId: lesson.instructorId,
      instructorName: lesson.instructor.name,
      vehicleId: lesson.vehicleId,
      vehicleRegistration: lesson.vehicle.registration,
      startsAt: lesson.startsAt.toISOString(),
      endsAt: lesson.endsAt.toISOString(),
      status: lesson.status,
      isTrial: lesson.isTrial,
      isExtra: lesson.isExtra,
      chargeAmount: lesson.chargeAmount.toFixed(2),
      pickupAddress: lesson.pickupAddress,
      lessonNumber,
      lessonCount,
    };
  });
}

async function formatLesson(lesson: LessonWithRelations): Promise<LessonDto> {
  const [dto] = await formatLessons([lesson]);
  return dto;
}

async function validateSchedulingConstraints(params: {
  learner: { status: string; vehicleType: VehicleType; prefersWomanInstructor: boolean };
  instructorId: string;
  vehicleId: string;
  startsAt: Date;
  durationMinutes: number;
  expectedVehicleType: VehicleType;
  tx: Prisma.TransactionClient;
}): Promise<{ endsAt: Date }> {
  const [instructor, vehicle, schedule] = await Promise.all([
    params.tx.instructor.findUnique({ where: { id: params.instructorId } }),
    params.tx.vehicle.findUnique({ where: { id: params.vehicleId } }),
    getSchoolScheduleSettings(params.tx),
  ]);

  if (!instructor) {
    throw new AppError("NOT_FOUND", 404, "Instructor not found");
  }
  if (!vehicle) {
    throw new AppError("NOT_FOUND", 404, "Vehicle not found");
  }
  if (instructor.status !== "ACTIVE") {
    throw new AppError("VALIDATION_FAILED", 422, "Instructor is currently on leave");
  }
  if (params.learner.prefersWomanInstructor && instructor.gender !== "FEMALE") {
    throw new AppError("VALIDATION_FAILED", 422, "Learner prefers a woman instructor");
  }
  if (vehicle.status !== "AVAILABLE") {
    throw new AppError("VALIDATION_FAILED", 422, "Vehicle is not available for booking");
  }
  if (vehicle.type !== params.expectedVehicleType) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      `Vehicle type ${vehicle.type} does not match required ${params.expectedVehicleType}`
    );
  }

  const endsAt = new Date(params.startsAt.getTime() + params.durationMinutes * MINUTE_MS);
  if (!isWithinShiftIST(params.startsAt, endsAt, instructor.shift, schedule)) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      `Lesson must fit inside ${instructor.shift} shift within ${schedule.openTime}-${schedule.closeTime} IST`
    );
  }

  return { endsAt };
}

async function resolveTargetEnrollment(tx: Prisma.TransactionClient, learnerId: string) {
  return tx.enrollment.findFirst({
    where: {
      learnerId,
      status: { in: ["ACTIVE", "COURSE_DONE", "FAILED"] },
    },
    orderBy: { createdAt: "desc" },
    include: { course: true },
  });
}

async function maybeCompleteEnrollment(
  tx: Prisma.TransactionClient,
  enrollmentId: string
): Promise<void> {
  const enrollment = await tx.enrollment.findUnique({
    where: { id: enrollmentId },
    select: { id: true, status: true, lessonsRemaining: true },
  });
  if (!enrollment || enrollment.status !== "ACTIVE" || enrollment.lessonsRemaining > 0) {
    return;
  }

  const remainingScheduled = await tx.lesson.count({
    where: {
      enrollmentId,
      isExtra: false,
      status: "SCHEDULED",
    },
  });
  if (remainingScheduled === 0) {
    await tx.enrollment.update({
      where: { id: enrollmentId },
      data: { status: "COURSE_DONE" },
    });
  }
}

async function findFreeSlotsForLearnerDate(params: {
  learnerId: string;
  dateStr: string;
  excludeLessonId?: string;
}): Promise<SlotDto[] | null> {
  const [learner, schedule] = await Promise.all([
    prisma.learner.findUnique({
      where: { id: params.learnerId },
      include: {
        enrollments: {
          where: { status: { in: ["ACTIVE", "COURSE_DONE", "FAILED"] } },
          orderBy: { createdAt: "desc" },
          take: 1,
          include: { course: true },
        },
      },
    }),
    getSchoolScheduleSettings(prisma),
  ]);
  if (!learner) {
    return null;
  }

  const activeEnrollment = learner.status === "ACTIVE" ? learner.enrollments[0] : undefined;
  const vehicleType = activeEnrollment ? activeEnrollment.course.vehicleType : learner.vehicleType;
  const lessonMinutes = activeEnrollment
    ? activeEnrollment.course.lessonMinutes
    : TRIAL_MINUTES[vehicleType];

  const bounds = getScheduleBounds(schedule);
  const { dayMidnightUtcMs } = istDateBoundsUtc(params.dateStr);
  const windowStart = new Date(dayMidnightUtcMs + bounds.openMinutes * MINUTE_MS);
  const windowEnd = new Date(dayMidnightUtcMs + bounds.closeMinutes * MINUTE_MS);

  const [instructors, vehicles, dayLessons] = await Promise.all([
    prisma.instructor.findMany({
      where: {
        status: "ACTIVE",
        ...(learner.prefersWomanInstructor ? { gender: "FEMALE" } : {}),
      },
      orderBy: { name: "asc" },
    }),
    prisma.vehicle.findMany({
      where: { status: "AVAILABLE", type: vehicleType },
      orderBy: { registration: "asc" },
    }),
    prisma.lesson.findMany({
      where: {
        ...(params.excludeLessonId ? { id: { not: params.excludeLessonId } } : {}),
        status: { in: ["SCHEDULED", "COMPLETED", "NO_SHOW"] },
        startsAt: { lt: windowEnd },
        endsAt: { gt: windowStart },
      },
      select: {
        learnerId: true,
        instructorId: true,
        vehicleId: true,
        startsAt: true,
        endsAt: true,
      },
    }),
  ]);

  const learnerWindows = dayLessons.filter((l) => l.learnerId === params.learnerId);
  const byInstructor = new Map<string, { startsAt: Date; endsAt: Date }[]>();
  const byVehicle = new Map<string, { startsAt: Date; endsAt: Date }[]>();

  for (const lesson of dayLessons) {
    const instList = byInstructor.get(lesson.instructorId) ?? [];
    instList.push({ startsAt: lesson.startsAt, endsAt: lesson.endsAt });
    byInstructor.set(lesson.instructorId, instList);

    const vehList = byVehicle.get(lesson.vehicleId) ?? [];
    vehList.push({ startsAt: lesson.startsAt, endsAt: lesson.endsAt });
    byVehicle.set(lesson.vehicleId, vehList);
  }

  const items: SlotDto[] = [];
  for (const instructor of instructors) {
    const { start, end } = bounds.shifts[instructor.shift];
    const effectiveEnd = Math.min(end, bounds.closeMinutes);
    const instWindows = byInstructor.get(instructor.id) ?? [];

    for (let minute = start; minute + lessonMinutes <= effectiveEnd; minute += bounds.stepMinutes) {
      const startMs = dayMidnightUtcMs + minute * MINUTE_MS;
      const endMs = startMs + lessonMinutes * MINUTE_MS;
      if (hasOverlap(learnerWindows, startMs, endMs) || hasOverlap(instWindows, startMs, endMs)) {
        continue;
      }

      const startsAtIso = new Date(startMs).toISOString();
      const endsAtIso = new Date(endMs).toISOString();

      for (const vehicle of vehicles) {
        const vehWindows = byVehicle.get(vehicle.id) ?? [];
        if (hasOverlap(vehWindows, startMs, endMs)) {
          continue;
        }
        items.push({
          startsAt: startsAtIso,
          endsAt: endsAtIso,
          instructorId: instructor.id,
          instructorName: instructor.name,
          vehicleId: vehicle.id,
          vehicleRegistration: vehicle.registration,
        });
      }
    }
  }

  items.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return items;
}

export async function findFreeSlots(
  input: SlotsQueryInput,
  session: Session
): Promise<{ items: SlotDto[] }> {
  const learnerId =
    session.role === "LEARNER" ? (input.learnerId ?? session.learnerId) : input.learnerId;
  if (!learnerId) {
    throw new AppError("VALIDATION_FAILED", 400, "learnerId is required");
  }
  if (session.role === "LEARNER" && learnerId !== session.learnerId) {
    throw new AppError("FORBIDDEN", 403, "Cannot view slots for another learner");
  }

  const items = await findFreeSlotsForLearnerDate({
    learnerId,
    dateStr: input.date,
  });
  if (!items) {
    throw new AppError("NOT_FOUND", 404, "Learner not found");
  }

  return { items };
}

export async function listLessons(
  input: LessonsQueryInput,
  session: Session
): Promise<{ items: LessonDto[] }> {
  if (session.role === "LEARNER") {
    if (!session.learnerId) {
      throw new AppError("FORBIDDEN", 403, "Learner profile missing");
    }
    if (input.learnerId && input.learnerId !== session.learnerId) {
      throw new AppError("FORBIDDEN", 403, "Cannot view lessons for another learner");
    }
  }

  if (session.role === "INSTRUCTOR") {
    if (!session.instructorId) {
      throw new AppError("FORBIDDEN", 403, "Instructor profile missing");
    }
    if (input.instructorId && input.instructorId !== session.instructorId) {
      throw new AppError("FORBIDDEN", 403, "Cannot view lessons for another instructor");
    }
  }

  const scopedLearnerId = session.role === "LEARNER" ? session.learnerId : input.learnerId;
  const scopedInstructorId =
    session.role === "INSTRUCTOR" ? session.instructorId : input.instructorId;

  const fromDate = input.from ? parseQueryBound(input.from, "start") : undefined;
  const toDate = input.to ? parseQueryBound(input.to, "end") : undefined;

  const lessons = await prisma.lesson.findMany({
    where: {
      ...(scopedLearnerId ? { learnerId: scopedLearnerId } : {}),
      ...(scopedInstructorId ? { instructorId: scopedInstructorId } : {}),
      ...(fromDate || toDate
        ? {
            startsAt: {
              ...(fromDate ? { gte: fromDate } : {}),
              ...(toDate ? { lte: toDate } : {}),
            },
          }
        : {}),
    },
    include: lessonInclude,
    orderBy: [{ startsAt: "asc" }, { createdAt: "asc" }],
  });

  return { items: await formatLessons(lessons) };
}

export async function bookLesson(input: BookLessonInput, session: Session): Promise<LessonDto> {
  if (session.role === "LEARNER" && input.learnerId !== session.learnerId) {
    throw new AppError("FORBIDDEN", 403, "Learners can only book their own lessons");
  }

  const startsAt = new Date(input.startsAt);
  let endsAtForCatch = startsAt;

  try {
    const created = await prisma.$transaction(async (tx) => {
      const learner = await tx.learner.findUnique({ where: { id: input.learnerId } });
      if (!learner) {
        throw new AppError("NOT_FOUND", 404, "Learner not found");
      }

      const isTrial = input.isTrial ?? learner.status === "PROSPECT";
      if (learner.status === "PROSPECT" && !isTrial) {
        throw new AppError(
          "VALIDATION_FAILED",
          422,
          "Prospect learners can only book trial lessons"
        );
      }

      let enrollmentId: string | null = null;
      let expectedVehicleType: VehicleType = learner.vehicleType;
      let durationMinutes = TRIAL_MINUTES[expectedVehicleType];
      let isExtra = false;
      let chargeAmount = new Prisma.Decimal(0);

      if (!isTrial) {
        const enrollment = await resolveTargetEnrollment(tx, learner.id);
        if (!enrollment) {
          throw new AppError("VALIDATION_FAILED", 422, "Learner has no eligible enrollment");
        }
        enrollmentId = enrollment.id;
        expectedVehicleType = enrollment.course.vehicleType;
        durationMinutes = enrollment.course.lessonMinutes;

        if (enrollment.status === "ACTIVE") {
          const updatedCount = await tx.$executeRaw`
            UPDATE enrollments
            SET lessons_remaining = lessons_remaining - 1,
                updated_at = NOW()
            WHERE id = ${enrollment.id}
              AND lessons_remaining > 0
          `;
          if (updatedCount === 0) {
            isExtra = true;
            chargeAmount = enrollment.course.extraLessonPrice;
          }
        } else {
          isExtra = true;
          chargeAmount = enrollment.course.extraLessonPrice;
        }
      }

      const { endsAt } = await validateSchedulingConstraints({
        learner,
        instructorId: input.instructorId,
        vehicleId: input.vehicleId,
        startsAt,
        durationMinutes,
        expectedVehicleType,
        tx,
      });
      endsAtForCatch = endsAt;

      const createdLesson = await tx.lesson.create({
        data: {
          learnerId: learner.id,
          enrollmentId,
          instructorId: input.instructorId,
          vehicleId: input.vehicleId,
          startsAt,
          endsAt,
          status: "SCHEDULED",
          isTrial,
          isExtra,
          chargeAmount,
          pickupAddress: input.pickupAddress ?? learner.pickupAddress,
        },
        include: lessonInclude,
      });

      if (isTrial) {
        await markTrialBooked(tx, learner.id);
      }

      return createdLesson;
    });

    return formatLesson(created);
  } catch (error) {
    return throwMappedOverlapError(error, {
      instructorId: input.instructorId,
      vehicleId: input.vehicleId,
      learnerId: input.learnerId,
      startsAt,
      endsAt: endsAtForCatch,
    });
  }
}

export async function moveLesson(
  lessonId: string,
  input: MoveLessonInput,
  session: Session
): Promise<LessonDto> {
  let overlapCandidate: OverlapCandidate | null = null;

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.lesson.findUnique({
        where: { id: lessonId },
        include: {
          learner: true,
          enrollment: { include: { course: true } },
        },
      });
      if (!existing) {
        throw new AppError("NOT_FOUND", 404, "Lesson not found");
      }
      if (session.role === "LEARNER" && existing.learnerId !== session.learnerId) {
        throw new AppError("FORBIDDEN", 403, "Cannot move another learner's lesson");
      }
      if (existing.status !== "SCHEDULED") {
        throw new AppError("ILLEGAL_TRANSITION", 409, "Only scheduled lessons can be moved");
      }

      // Refuse moves inside the 3-hour window; the learner must cancel under the penalty rule instead.
      if (existing.startsAt.getTime() - Date.now() < THREE_HOURS_MS) {
        throw new AppError(
          "ILLEGAL_TRANSITION",
          409,
          "Cannot move a lesson less than 3 hours before start"
        );
      }

      const targetStartsAt = input.startsAt ? new Date(input.startsAt) : existing.startsAt;
      const targetInstructorId = input.instructorId ?? existing.instructorId;
      const targetVehicleId = input.vehicleId ?? existing.vehicleId;

      const expectedVehicleType =
        existing.isTrial || !existing.enrollment
          ? existing.learner.vehicleType
          : existing.enrollment.course.vehicleType;
      const durationMinutes =
        existing.isTrial || !existing.enrollment
          ? TRIAL_MINUTES[expectedVehicleType]
          : existing.enrollment.course.lessonMinutes;

      const { endsAt } = await validateSchedulingConstraints({
        learner: existing.learner,
        instructorId: targetInstructorId,
        vehicleId: targetVehicleId,
        startsAt: targetStartsAt,
        durationMinutes,
        expectedVehicleType,
        tx,
      });

      overlapCandidate = {
        excludeLessonId: existing.id,
        instructorId: targetInstructorId,
        vehicleId: targetVehicleId,
        learnerId: existing.learnerId,
        startsAt: targetStartsAt,
        endsAt,
      };

      const claimed = await tx.lesson.updateMany({
        where: { id: existing.id, status: "SCHEDULED" },
        data: {
          startsAt: targetStartsAt,
          endsAt,
          instructorId: targetInstructorId,
          vehicleId: targetVehicleId,
        },
      });
      if (claimed.count === 0) {
        throw new AppError("ILLEGAL_TRANSITION", 409, "Lesson is no longer scheduled");
      }

      return tx.lesson.findUniqueOrThrow({
        where: { id: existing.id },
        include: lessonInclude,
      });
    });

    return formatLesson(updated);
  } catch (error) {
    if (!overlapCandidate) {
      throw error;
    }
    return throwMappedOverlapError(error, overlapCandidate);
  }
}

// Enforce the 3-hour cancel penalty and use an atomic status guard so concurrent cancels cannot refund twice.
export async function cancelLesson(lessonId: string, session: Session): Promise<LessonDto> {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.lesson.findUnique({ where: { id: lessonId } });
    if (!existing) {
      throw new AppError("NOT_FOUND", 404, "Lesson not found");
    }
    if (session.role === "LEARNER" && existing.learnerId !== session.learnerId) {
      throw new AppError("FORBIDDEN", 403, "Cannot cancel another learner's lesson");
    }
    if (existing.status !== "SCHEDULED") {
      throw new AppError("ILLEGAL_TRANSITION", 409, "Only scheduled lessons can be cancelled");
    }

    const isFreeCancel = existing.startsAt.getTime() - Date.now() >= THREE_HOURS_MS;
    const nextStatus = isFreeCancel ? "CANCELLED_FREE" : "CANCELLED_LATE";

    const claimed = await tx.lesson.updateMany({
      where: { id: existing.id, status: "SCHEDULED" },
      data: { status: nextStatus },
    });
    if (claimed.count === 0) {
      throw new AppError("ILLEGAL_TRANSITION", 409, "Lesson is no longer scheduled");
    }

    if (isFreeCancel && !existing.isTrial && !existing.isExtra && existing.enrollmentId) {
      await tx.enrollment.update({
        where: { id: existing.enrollmentId },
        data: { lessonsRemaining: { increment: 1 } },
      });
    }

    return tx.lesson.findUniqueOrThrow({
      where: { id: existing.id },
      include: lessonInclude,
    });
  });

  return formatLesson(updated);
}

async function finishLesson(
  lessonId: string,
  targetStatus: "COMPLETED" | "NO_SHOW",
  session: Session
): Promise<LessonDto> {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.lesson.findUnique({ where: { id: lessonId } });
    if (!existing) {
      throw new AppError("NOT_FOUND", 404, "Lesson not found");
    }
    if (session.role === "INSTRUCTOR" && existing.instructorId !== session.instructorId) {
      throw new AppError("FORBIDDEN", 403, "Instructors can only mark their own lessons");
    }
    if (existing.status !== "SCHEDULED") {
      throw new AppError("ILLEGAL_TRANSITION", 409, "Only scheduled lessons can be finalized");
    }

    const claimed = await tx.lesson.updateMany({
      where: { id: existing.id, status: "SCHEDULED" },
      data: { status: targetStatus },
    });
    if (claimed.count === 0) {
      throw new AppError("ILLEGAL_TRANSITION", 409, "Lesson is no longer scheduled");
    }

    if (existing.enrollmentId) {
      await maybeCompleteEnrollment(tx, existing.enrollmentId);
    }

    return tx.lesson.findUniqueOrThrow({
      where: { id: existing.id },
      include: lessonInclude,
    });
  });

  return formatLesson(updated);
}

export async function completeLesson(lessonId: string, session: Session): Promise<LessonDto> {
  return finishLesson(lessonId, "COMPLETED", session);
}

export async function markNoShow(lessonId: string, session: Session): Promise<LessonDto> {
  return finishLesson(lessonId, "NO_SHOW", session);
}

export async function listFutureScheduledLessonsForVehicle(
  vehicleId: string
): Promise<LessonDto[]> {
  const lessons = await prisma.lesson.findMany({
    where: {
      vehicleId,
      status: "SCHEDULED",
      startsAt: { gt: new Date() },
    },
    include: lessonInclude,
    orderBy: [{ startsAt: "asc" }, { createdAt: "asc" }],
  });
  return formatLessons(lessons);
}
