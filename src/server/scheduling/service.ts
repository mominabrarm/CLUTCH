import { Gender, Prisma, VehicleType } from "@prisma/client";
import type { Session } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { formatEventWhenIST, publish } from "@/lib/events";
import { IST_OFFSET_MS } from "@/lib/format";
import {
  getBookingDateError,
  getTodayIstDateString,
  lessonDurationSchema,
  toIstDateString,
} from "@/lib/validation";
import { getSchoolScheduleSettings, type SchoolScheduleSettings } from "@/server/catalog/service";
import { markTrialBooked } from "@/server/enquiries/service";
import type {
  AvailabilityQueryInput,
  BookLessonInput,
  CreateLeaveInput,
  LessonsQueryInput,
  MoveLessonInput,
  SlotsQueryInput,
} from "@/server/scheduling/schemas";

const THREE_HOURS_MS = 3 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const MAX_OVERLAP_SUGGESTIONS = 3;
const MIN_DURATION_MINUTES = 20;
const DURATION_STEP_MINUTES = 5;
const SUGGESTION_SPACING_MINUTES = 15;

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
  vehicleName: string;
  makeModel: string | null;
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
  vehicleName: string;
  makeModel: string | null;
  startsAt: string;
  endsAt: string;
  status: string;
  isTrial: boolean;
  isExtra: boolean;
  chargeAmount: string;
  pickupAddress: string | null;
  remindedAt?: string | null;
  needsNewInstructor?: boolean;
  lessonNumber: number | null;
  lessonCount: number | null;
};

type LessonWithRelations = Prisma.LessonGetPayload<{
  include: {
    learner: { select: { name: true } };
    instructor: { select: { name: true } };
    vehicle: { select: { registration: true; nickname: true; makeModel: true } };
    enrollment: { include: { course: { select: { lessonCount: true } } } };
  };
}>;

const lessonInclude = {
  learner: { select: { name: true } },
  instructor: { select: { name: true } },
  vehicle: { select: { registration: true, nickname: true, makeModel: true } },
  enrollment: { include: { course: { select: { lessonCount: true } } } },
} satisfies Prisma.LessonInclude;

type OverlapSuggestion = {
  startsAt: string;
  instructorId: string;
  instructorName: string;
  vehicleId: string;
  vehicleRegistration: string;
  vehicleName: string;
  makeModel: string | null;
};

type AvailabilityInstructorDto = {
  id: string;
  name: string;
  gender: Gender;
  workStart: string;
  workEnd: string;
};

type AvailabilityVehicleDto = {
  id: string;
  registration: string;
  nickname: string | null;
  makeModel: string | null;
  vehicleName: string;
  type: VehicleType;
  isDualControl: boolean;
};

export type AvailabilityDto = {
  instructors: AvailabilityInstructorDto[];
  vehicles: AvailabilityVehicleDto[];
  reason?: string;
  suggestions?: OverlapSuggestion[];
};

function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || fullName;
}

function validateDurationMinutes(durationMinutes: number): number {
  const parsed = lessonDurationSchema.safeParse(durationMinutes);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_FAILED",
      400,
      parsed.error.issues[0]?.message ?? "Invalid lesson duration."
    );
  }
  return parsed.data;
}

function validateStartTimeStep(startsAt: Date): void {
  if (
    startsAt.getUTCSeconds() !== 0 ||
    startsAt.getUTCMilliseconds() !== 0 ||
    startsAt.getUTCMinutes() % DURATION_STEP_MINUTES !== 0
  ) {
    throw new AppError("VALIDATION_FAILED", 400, "Start time must be in 5-minute steps.");
  }
}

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

function formatTimeRangeIst(startsAt: Date, endsAt: Date): string {
  const startLabel = formatIstClock(startsAt);
  const endLabel = formatIstClock(endsAt);
  const [startTime, startPeriod] = startLabel.split(" ");
  const [, endPeriod] = endLabel.split(" ");
  return startPeriod && startPeriod === endPeriod
    ? `${startTime} to ${endLabel}`
    : `${startLabel} to ${endLabel}`;
}

function formatOverlapMessage(
  resource: OverlapResource,
  clashing: {
    startsAt: Date;
    endsAt: Date;
    instructor: { name: string };
    vehicle: { registration: string; nickname: string | null };
    learner: { name: string };
  } | null,
  fallback: OverlapCandidate
): string {
  const startsAt = clashing?.startsAt ?? fallback.startsAt;
  const endsAt = clashing?.endsAt ?? fallback.endsAt;
  const rangeText = formatTimeRangeIst(startsAt, endsAt);

  if (resource === "instructor") {
    const name = clashing?.instructor.name ?? "This instructor";
    return `${name} is already teaching from ${rangeText} IST.`;
  }
  if (resource === "vehicle") {
    const name = clashing?.vehicle.nickname ?? clashing?.vehicle.registration ?? "This vehicle";
    return `${name} is already booked from ${rangeText} IST.`;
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
} {
  return {
    openMinutes: parseHhmmToMinutes(schedule.openTime),
    closeMinutes: parseHhmmToMinutes(schedule.closeTime),
    stepMinutes: schedule.slotStepMinutes,
  };
}

function istDateOnlyFromDate(date: Date): Date {
  return new Date(`${toIstDateString(date)}T00:00:00.000Z`);
}

function istDateOnlyFromString(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

function isDateOnLeave(dateOnly: Date, leave: { fromDate: Date; toDate: Date }): boolean {
  const t = dateOnly.getTime();
  return leave.fromDate.getTime() <= t && leave.toDate.getTime() >= t;
}
function istDateBoundsUtc(dateStr: string): { dayMidnightUtcMs: number } {
  const [yStr, mStr, dStr] = dateStr.split("-");
  const year = Number(yStr);
  const month = Number(mStr) - 1;
  const day = Number(dStr);
  return { dayMidnightUtcMs: Date.UTC(year, month, day, 0, 0, 0) - IST_OFFSET_MS };
}

function getDayScheduleWindowMs(
  startsAt: Date,
  schedule: SchoolScheduleSettings
): {
  dayMidnightUtcMs: number;
  openMs: number;
  closeMs: number;
  bounds: ReturnType<typeof getScheduleBounds>;
} {
  const startIst = new Date(startsAt.getTime() + IST_OFFSET_MS);
  const dayMidnightUtcMs =
    Date.UTC(startIst.getUTCFullYear(), startIst.getUTCMonth(), startIst.getUTCDate(), 0, 0, 0) -
    IST_OFFSET_MS;
  const bounds = getScheduleBounds(schedule);
  const openMs = dayMidnightUtcMs + bounds.openMinutes * MINUTE_MS;
  const closeMs = dayMidnightUtcMs + bounds.closeMinutes * MINUTE_MS;
  return { dayMidnightUtcMs, openMs, closeMs, bounds };
}

function getInstructorWindowMs(
  startsAt: Date,
  workStart: string,
  workEnd: string,
  schedule: SchoolScheduleSettings
): { openMs: number; closeMs: number; instStartMs: number; instEndMs: number } {
  const { dayMidnightUtcMs, openMs, closeMs } = getDayScheduleWindowMs(startsAt, schedule);
  const startMin = parseHhmmToMinutes(workStart);
  const endMin = parseHhmmToMinutes(workEnd);
  const instStartMs = Math.max(openMs, dayMidnightUtcMs + startMin * MINUTE_MS);
  const instEndMs = Math.min(closeMs, dayMidnightUtcMs + endMin * MINUTE_MS);
  return { openMs, closeMs, instStartMs, instEndMs };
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
    vehicleName: slot.vehicleName,
    makeModel: slot.makeModel,
  };
}

function pickPreferredSlot(group: SlotDto[], preferredVehicleId: string): SlotDto | undefined {
  return group.find((slot) => slot.vehicleId === preferredVehicleId) ?? group[0];
}

async function findOverlapSuggestions(candidate: OverlapCandidate): Promise<OverlapSuggestion[]> {
  try {
    const durationMinutes = Math.round(
      (candidate.endsAt.getTime() - candidate.startsAt.getTime()) / MINUTE_MS
    );
    const freeSlots = await findFreeSlotsForLearnerDate({
      learnerId: candidate.learnerId,
      dateStr: toIstDateString(candidate.startsAt),
      excludeLessonId: candidate.excludeLessonId,
      durationMinutes: durationMinutes >= MIN_DURATION_MINUTES ? durationMinutes : undefined,
      stepMinutesOverride: DURATION_STEP_MINUTES,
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

async function findAvailabilitySuggestions(params: {
  learnerId: string;
  startsAt: Date;
  durationMinutes: number;
}): Promise<OverlapSuggestion[]> {
  try {
    const freeSlots = await findFreeSlotsForLearnerDate({
      learnerId: params.learnerId,
      dateStr: toIstDateString(params.startsAt),
      durationMinutes: params.durationMinutes,
      stepMinutesOverride: DURATION_STEP_MINUTES,
    });
    if (!freeSlots || freeSlots.length === 0) {
      return [];
    }

    const byStart = new Map<string, SlotDto>();
    for (const slot of freeSlots) {
      if (!byStart.has(slot.startsAt)) {
        byStart.set(slot.startsAt, slot);
      }
    }

    const targetMs = params.startsAt.getTime();
    const entries = Array.from(byStart.values()).map((slot) => ({
      slot,
      ms: new Date(slot.startsAt).getTime(),
    }));
    const afterOrAt = entries.filter((entry) => entry.ms >= targetMs).sort((a, b) => a.ms - b.ms);
    const before = entries.filter((entry) => entry.ms < targetMs).sort((a, b) => b.ms - a.ms);
    const ordered = afterOrAt.length > 0 ? [...afterOrAt, ...before] : before;

    const picked: OverlapSuggestion[] = [];
    const pickedMs: number[] = [];
    const minSpacingMs = SUGGESTION_SPACING_MINUTES * MINUTE_MS;

    for (const entry of ordered) {
      if (picked.length >= MAX_OVERLAP_SUGGESTIONS) break;
      if (pickedMs.some((ms) => Math.abs(ms - entry.ms) < minSpacingMs)) continue;
      picked.push(toOverlapSuggestion(entry.slot));
      pickedMs.push(entry.ms);
    }

    if (picked.length < MAX_OVERLAP_SUGGESTIONS) {
      for (const entry of ordered) {
        if (picked.length >= MAX_OVERLAP_SUGGESTIONS) break;
        if (pickedMs.includes(entry.ms)) continue;
        picked.push(toOverlapSuggestion(entry.slot));
        pickedMs.push(entry.ms);
      }
    }

    return picked;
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
        vehicle: { select: { registration: true, nickname: true } },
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
  const instructorIds = Array.from(new Set(lessons.map((l) => l.instructorId)));

  const ordinalByLessonId = new Map<string, number>();
  const leavesByInstructor = new Map<string, Array<{ fromDate: Date; toDate: Date }>>();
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

  if (instructorIds.length > 0) {
    const leaves = await prisma.instructorLeave.findMany({
      where: { instructorId: { in: instructorIds } },
      select: { instructorId: true, fromDate: true, toDate: true },
    });
    for (const leave of leaves) {
      const list = leavesByInstructor.get(leave.instructorId) ?? [];
      list.push({ fromDate: leave.fromDate, toDate: leave.toDate });
      leavesByInstructor.set(leave.instructorId, list);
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
    const lessonDateOnly = istDateOnlyFromDate(lesson.startsAt);
    const needsNewInstructor =
      lesson.status === "SCHEDULED" &&
      (leavesByInstructor.get(lesson.instructorId) ?? []).some((leave) =>
        isDateOnLeave(lessonDateOnly, leave)
      );

    return {
      id: lesson.id,
      learnerId: lesson.learnerId,
      learnerName: lesson.learner.name,
      enrollmentId: lesson.enrollmentId,
      instructorId: lesson.instructorId,
      instructorName: lesson.instructor.name,
      vehicleId: lesson.vehicleId,
      vehicleRegistration: lesson.vehicle.registration,
      vehicleName: lesson.vehicle.nickname ?? lesson.vehicle.registration,
      makeModel: lesson.vehicle.makeModel,
      startsAt: lesson.startsAt.toISOString(),
      endsAt: lesson.endsAt.toISOString(),
      status: lesson.status,
      isTrial: lesson.isTrial,
      isExtra: lesson.isExtra,
      chargeAmount: lesson.chargeAmount.toFixed(2),
      pickupAddress: lesson.pickupAddress,
      remindedAt: lesson.remindedAt ? lesson.remindedAt.toISOString() : null,
      needsNewInstructor,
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
  ignoreGenderPreference?: boolean;
  tx: Prisma.TransactionClient;
}): Promise<{ endsAt: Date }> {
  const targetDateOnly = istDateOnlyFromDate(params.startsAt);
  const [instructor, leaveRecord, vehicle, schedule] = await Promise.all([
    params.tx.instructor.findUnique({ where: { id: params.instructorId } }),
    params.tx.instructorLeave.findFirst({
      where: {
        instructorId: params.instructorId,
        fromDate: { lte: targetDateOnly },
        toDate: { gte: targetDateOnly },
      },
      select: { id: true },
    }),
    params.tx.vehicle.findUnique({ where: { id: params.vehicleId } }),
    getSchoolScheduleSettings(params.tx),
  ]);

  if (!instructor) {
    throw new AppError("NOT_FOUND", 404, "Instructor not found");
  }
  if (!vehicle) {
    throw new AppError("NOT_FOUND", 404, "Vehicle not found");
  }
  if (instructor.status !== "ACTIVE" || leaveRecord) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      leaveRecord
        ? `${instructor.name} is on leave on ${toIstDateString(params.startsAt)}.`
        : "Instructor is currently on leave"
    );
  }
  if (
    !params.ignoreGenderPreference &&
    params.learner.prefersWomanInstructor &&
    instructor.gender !== "FEMALE"
  ) {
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
  const { openMs, closeMs, instStartMs, instEndMs } = getInstructorWindowMs(
    params.startsAt,
    instructor.workStart,
    instructor.workEnd,
    schedule
  );
  const startMs = params.startsAt.getTime();
  const endMs = endsAt.getTime();

  if (startMs < openMs) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      `Lessons cannot start before opening time (${formatIstClock(new Date(openMs))}).`
    );
  }
  if (startMs >= closeMs) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      `Lessons must start before closing time (${formatIstClock(new Date(closeMs))}).`
    );
  }
  if (endMs > closeMs) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      `This lesson would end after closing time (${formatIstClock(new Date(closeMs))}).`
    );
  }
  if (startMs < instStartMs) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      `${firstName(instructor.name)} starts work at ${formatIstClock(new Date(instStartMs))}.`
    );
  }
  if (endMs > instEndMs) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      `${firstName(instructor.name)} finishes work at ${formatIstClock(new Date(instEndMs))}.`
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
  durationMinutes?: number;
  stepMinutesOverride?: number;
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
  const lessonMinutes =
    params.durationMinutes ??
    (activeEnrollment ? activeEnrollment.course.lessonMinutes : TRIAL_MINUTES[vehicleType]);

  const bounds = getScheduleBounds(schedule);
  const stepMinutes = params.stepMinutesOverride ?? bounds.stepMinutes;
  const { dayMidnightUtcMs } = istDateBoundsUtc(params.dateStr);
  const windowStart = new Date(dayMidnightUtcMs + bounds.openMinutes * MINUTE_MS);
  const windowEnd = new Date(dayMidnightUtcMs + bounds.closeMinutes * MINUTE_MS);

  const targetDateOnly = istDateOnlyFromString(params.dateStr);
  const [rawInstructors, leaveRecords, vehicles, dayLessons] = await Promise.all([
    prisma.instructor.findMany({
      where: {
        status: "ACTIVE",
        ...(learner.prefersWomanInstructor ? { gender: "FEMALE" } : {}),
      },
      orderBy: { name: "asc" },
    }),
    prisma.instructorLeave.findMany({
      where: {
        fromDate: { lte: targetDateOnly },
        toDate: { gte: targetDateOnly },
      },
      select: { instructorId: true },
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
  const onLeaveIds = new Set(leaveRecords.map((leave) => leave.instructorId));
  const instructors = rawInstructors.filter((inst) => !onLeaveIds.has(inst.id));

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
    const rawStart = Math.max(bounds.openMinutes, parseHhmmToMinutes(instructor.workStart));
    const offset = (rawStart - bounds.openMinutes) % stepMinutes;
    const start = offset === 0 ? rawStart : rawStart + (stepMinutes - offset);
    const effectiveEnd = Math.min(bounds.closeMinutes, parseHhmmToMinutes(instructor.workEnd));
    const instWindows = byInstructor.get(instructor.id) ?? [];

    for (let minute = start; minute + lessonMinutes <= effectiveEnd; minute += stepMinutes) {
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
          vehicleName: vehicle.nickname ?? vehicle.registration,
          makeModel: vehicle.makeModel,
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
  const dateError = getBookingDateError(input.date);
  if (dateError) {
    throw new AppError("VALIDATION_FAILED", 400, dateError);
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

export async function getAvailability(
  input: AvailabilityQueryInput,
  session: Session
): Promise<AvailabilityDto> {
  const learnerId =
    session.role === "LEARNER" ? (input.learnerId ?? session.learnerId) : input.learnerId;
  if (!learnerId) {
    throw new AppError("VALIDATION_FAILED", 400, "learnerId is required");
  }
  if (session.role === "LEARNER" && learnerId !== session.learnerId) {
    throw new AppError("FORBIDDEN", 403, "Cannot view availability for another learner");
  }

  const startsAt = new Date(input.startsAt);
  if (toIstDateString(startsAt) < getTodayIstDateString()) {
    throw new AppError("VALIDATION_FAILED", 400, "Booking date cannot be in the past.");
  }
  validateStartTimeStep(startsAt);
  const requestedDuration =
    input.durationMinutes !== undefined
      ? validateDurationMinutes(input.durationMinutes)
      : undefined;

  const [learner, schedule] = await Promise.all([
    prisma.learner.findUnique({
      where: { id: learnerId },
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
    throw new AppError("NOT_FOUND", 404, "Learner not found");
  }

  const activeEnrollment = learner.status === "ACTIVE" ? learner.enrollments[0] : undefined;
  const vehicleType = activeEnrollment ? activeEnrollment.course.vehicleType : learner.vehicleType;
  const durationMinutes =
    requestedDuration ??
    (activeEnrollment ? activeEnrollment.course.lessonMinutes : TRIAL_MINUTES[vehicleType]);
  const endsAt = new Date(startsAt.getTime() + durationMinutes * MINUTE_MS);

  const { openMs, closeMs } = getDayScheduleWindowMs(startsAt, schedule);
  const startMs = startsAt.getTime();
  const endMs = endsAt.getTime();

  if (startMs < openMs || startMs >= closeMs || endMs > closeMs) {
    const reason =
      startMs < openMs
        ? `Lessons cannot start before opening time (${formatIstClock(new Date(openMs))}).`
        : startMs >= closeMs
          ? `Lessons must start before closing time (${formatIstClock(new Date(closeMs))}).`
          : `This lesson would end after closing time (${formatIstClock(new Date(closeMs))}).`;
    const suggestions = await findAvailabilitySuggestions({ learnerId, startsAt, durationMinutes });
    return { instructors: [], vehicles: [], reason, suggestions };
  }

  const filterFemaleOnly =
    input.femaleOnly !== undefined
      ? input.femaleOnly === "true" || input.femaleOnly === "1"
      : learner.prefersWomanInstructor;

  const targetDateOnly = istDateOnlyFromDate(startsAt);
  const [rawInstructors, leaveRecords, vehicles, overlappingLessons] = await Promise.all([
    prisma.instructor.findMany({
      where: {
        status: "ACTIVE",
        ...(filterFemaleOnly ? { gender: "FEMALE" } : {}),
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true, gender: true, workStart: true, workEnd: true },
    }),
    prisma.instructorLeave.findMany({
      where: {
        fromDate: { lte: targetDateOnly },
        toDate: { gte: targetDateOnly },
      },
      select: { instructorId: true },
    }),
    prisma.vehicle.findMany({
      where: { status: "AVAILABLE", type: vehicleType },
      orderBy: { registration: "asc" },
      select: {
        id: true,
        registration: true,
        nickname: true,
        makeModel: true,
        type: true,
        isDualControl: true,
      },
    }),
    prisma.lesson.findMany({
      where: {
        status: { in: ["SCHEDULED", "COMPLETED", "NO_SHOW"] },
        startsAt: { lt: endsAt },
        endsAt: { gt: startsAt },
      },
      select: {
        learnerId: true,
        instructorId: true,
        vehicleId: true,
        startsAt: true,
        endsAt: true,
        instructor: { select: { name: true } },
        vehicle: { select: { registration: true, nickname: true } },
        learner: { select: { name: true } },
      },
    }),
  ]);
  const onLeaveIds = new Set(leaveRecords.map((leave) => leave.instructorId));
  const instructors = rawInstructors.filter((inst) => !onLeaveIds.has(inst.id));

  const learnerClash = overlappingLessons.find((lesson) => lesson.learnerId === learnerId);
  if (learnerClash) {
    const reason = formatOverlapMessage("learner", learnerClash, {
      learnerId,
      instructorId: learnerClash.instructorId,
      vehicleId: learnerClash.vehicleId,
      startsAt,
      endsAt,
    });
    const suggestions = await findAvailabilitySuggestions({ learnerId, startsAt, durationMinutes });
    return { instructors: [], vehicles: [], reason, suggestions };
  }

  const busyInstructorIds = new Set(overlappingLessons.map((lesson) => lesson.instructorId));
  const busyVehicleIds = new Set(overlappingLessons.map((lesson) => lesson.vehicleId));

  const onShiftInstructors = instructors.filter((instructor) => {
    const { instStartMs, instEndMs } = getInstructorWindowMs(
      startsAt,
      instructor.workStart,
      instructor.workEnd,
      schedule
    );
    return startMs >= instStartMs && endMs <= instEndMs;
  });
  const freeInstructors = onShiftInstructors.filter(
    (instructor) => !busyInstructorIds.has(instructor.id)
  );
  const freeVehicles: AvailabilityVehicleDto[] = vehicles
    .filter((vehicle) => !busyVehicleIds.has(vehicle.id))
    .map((vehicle) => ({
      ...vehicle,
      vehicleName: vehicle.nickname ?? vehicle.registration,
    }));

  if (freeInstructors.length === 0) {
    const rangeText = formatTimeRangeIst(startsAt, endsAt);
    let reason: string;
    if (instructors.length === 0) {
      reason =
        rawInstructors.length > 0 && onLeaveIds.size > 0
          ? filterFemaleOnly
            ? "All active woman instructors are on leave on this date."
            : "All active instructors are on leave on this date."
          : filterFemaleOnly
            ? "No woman instructor is active right now."
            : "No active instructor is available right now.";
    } else if (onShiftInstructors.length === 0) {
      if (instructors.length === 1) {
        const only = instructors[0];
        const { instStartMs, instEndMs } = getInstructorWindowMs(
          startsAt,
          only.workStart,
          only.workEnd,
          schedule
        );
        reason = `${firstName(only.name)} works ${formatIstClock(new Date(instStartMs))}–${formatIstClock(new Date(instEndMs))}.`;
      } else {
        reason = `No instructor is working from ${rangeText} IST.`;
      }
    } else {
      reason = filterFemaleOnly
        ? `All woman instructors are already teaching from ${rangeText} IST.`
        : `All working instructors are already teaching from ${rangeText} IST.`;
    }

    const suggestions = await findAvailabilitySuggestions({ learnerId, startsAt, durationMinutes });
    return { instructors: [], vehicles: freeVehicles, reason, suggestions };
  }

  if (freeVehicles.length === 0) {
    const label = vehicleType === "CAR" ? "car" : "scooter";
    const rangeText = formatTimeRangeIst(startsAt, endsAt);
    const reason =
      vehicles.length === 0
        ? `No ${label} is currently available for booking.`
        : `All ${label}s are already booked from ${rangeText} IST.`;
    const suggestions = await findAvailabilitySuggestions({ learnerId, startsAt, durationMinutes });
    return { instructors: freeInstructors, vehicles: [], reason, suggestions };
  }

  return { instructors: freeInstructors, vehicles: freeVehicles };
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
  if (toIstDateString(startsAt) < getTodayIstDateString()) {
    throw new AppError("VALIDATION_FAILED", 400, "Booking date cannot be in the past.");
  }
  validateStartTimeStep(startsAt);
  const requestedDuration =
    input.durationMinutes !== undefined
      ? validateDurationMinutes(input.durationMinutes)
      : undefined;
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
        durationMinutes: requestedDuration ?? durationMinutes,
        expectedVehicleType,
        ignoreGenderPreference:
          Boolean(input.allowAnyInstructorGender) &&
          (session.role === "OWNER" || session.role === "STAFF"),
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

    publish({
      type: "lesson.booked",
      at: new Date().toISOString(),
      learnerId: created.learnerId,
      instructorId: created.instructorId,
      vehicleId: created.vehicleId,
      message: `${firstName(created.learner.name)} booked a ${created.isTrial ? "trial lesson" : "lesson"} with ${firstName(created.instructor.name)} in ${created.vehicle.nickname ?? created.vehicle.registration} at ${formatEventWhenIST(created.startsAt)}.`,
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
  if (input.startsAt !== undefined) {
    const requestedStart = new Date(input.startsAt);
    if (toIstDateString(requestedStart) < getTodayIstDateString()) {
      throw new AppError("VALIDATION_FAILED", 400, "Booking date cannot be in the past.");
    }
    validateStartTimeStep(requestedStart);
  }
  const requestedDuration =
    input.durationMinutes !== undefined
      ? validateDurationMinutes(input.durationMinutes)
      : undefined;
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
        requestedDuration ??
        (existing.isTrial || !existing.enrollment
          ? TRIAL_MINUTES[expectedVehicleType]
          : existing.enrollment.course.lessonMinutes);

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

      const lesson = await tx.lesson.findUniqueOrThrow({
        where: { id: existing.id },
        include: lessonInclude,
      });

      return { lesson, previousInstructorId: existing.instructorId };
    });

    publish({
      type: "lesson.moved",
      at: new Date().toISOString(),
      learnerId: updated.lesson.learnerId,
      instructorId: updated.lesson.instructorId,
      vehicleId: updated.lesson.vehicleId,
      ...(updated.previousInstructorId !== updated.lesson.instructorId
        ? { previousInstructorId: updated.previousInstructorId }
        : {}),
      message: `${firstName(updated.lesson.learner.name)}'s lesson moved to ${updated.lesson.vehicle.nickname ?? updated.lesson.vehicle.registration} with ${firstName(updated.lesson.instructor.name)} at ${formatEventWhenIST(updated.lesson.startsAt)}.`,
    });

    return formatLesson(updated.lesson);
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

  publish({
    type: "lesson.cancelled",
    at: new Date().toISOString(),
    learnerId: updated.learnerId,
    instructorId: updated.instructorId,
    vehicleId: updated.vehicleId,
    message: `${firstName(updated.learner.name)}'s lesson at ${formatEventWhenIST(updated.startsAt)} was cancelled.`,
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

  publish({
    type: targetStatus === "COMPLETED" ? "lesson.completed" : "lesson.no_show",
    at: new Date().toISOString(),
    learnerId: updated.learnerId,
    instructorId: updated.instructorId,
    vehicleId: updated.vehicleId,
    message:
      targetStatus === "COMPLETED"
        ? `${firstName(updated.learner.name)}'s lesson with ${firstName(updated.instructor.name)} was completed.`
        : `${firstName(updated.learner.name)} was marked no-show for ${formatEventWhenIST(updated.startsAt)}.`,
  });

  return formatLesson(updated);
}

export async function completeLesson(lessonId: string, session: Session): Promise<LessonDto> {
  return finishLesson(lessonId, "COMPLETED", session);
}

export async function markNoShow(lessonId: string, session: Session): Promise<LessonDto> {
  return finishLesson(lessonId, "NO_SHOW", session);
}

export async function rollbackLesson(lessonId: string, session: Session): Promise<LessonDto> {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.lesson.findUnique({ where: { id: lessonId } });
    if (!existing) {
      throw new AppError("NOT_FOUND", 404, "Lesson not found");
    }
    if (session.role === "INSTRUCTOR" && existing.instructorId !== session.instructorId) {
      throw new AppError("FORBIDDEN", 403, "Instructors can only roll back their own lessons");
    }
    if (existing.status !== "COMPLETED" && existing.status !== "NO_SHOW") {
      throw new AppError(
        "ILLEGAL_TRANSITION",
        409,
        "Only completed or no-show lessons can be rolled back"
      );
    }

    const claimed = await tx.lesson.updateMany({
      where: { id: existing.id, status: { in: ["COMPLETED", "NO_SHOW"] } },
      data: { status: "SCHEDULED" },
    });
    if (claimed.count === 0) {
      throw new AppError("ILLEGAL_TRANSITION", 409, "Lesson is no longer completed or no-show");
    }

    if (!existing.isExtra && existing.enrollmentId) {
      await tx.enrollment.updateMany({
        where: { id: existing.enrollmentId, status: "COURSE_DONE" },
        data: { status: "ACTIVE" },
      });
    }

    return tx.lesson.findUniqueOrThrow({
      where: { id: existing.id },
      include: lessonInclude,
    });
  });

  publish({
    type: "lesson.rolled_back",
    at: new Date().toISOString(),
    learnerId: updated.learnerId,
    instructorId: updated.instructorId,
    vehicleId: updated.vehicleId,
    message: `${firstName(updated.learner.name)}'s lesson at ${formatEventWhenIST(updated.startsAt)} was rolled back to scheduled.`,
  });

  return formatLesson(updated);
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

const DAY_MS = 24 * 60 * 60 * 1000;

export async function markLessonReminded(lessonId: string, reminded: boolean) {
  const existing = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: { id: true },
  });
  if (!existing) {
    throw new AppError("NOT_FOUND", 404, "We could not find that lesson.");
  }

  const updated = await prisma.lesson.update({
    where: { id: existing.id },
    data: { remindedAt: reminded ? new Date() : null },
    select: { id: true, remindedAt: true },
  });

  return {
    id: updated.id,
    remindedAt: updated.remindedAt ? updated.remindedAt.toISOString() : null,
  };
}

export async function getTomorrowReminders() {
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

  return {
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
  };
}

export async function createInstructorLeave(instructorId: string, input: CreateLeaveInput) {
  const instructor = await prisma.instructor.findUnique({
    where: { id: instructorId },
    select: { id: true, name: true },
  });
  if (!instructor) {
    throw new AppError("NOT_FOUND", 404, "We could not find that instructor.");
  }

  const leave = await prisma.instructorLeave.create({
    data: {
      instructorId: instructor.id,
      fromDate: new Date(`${input.fromDate}T00:00:00.000Z`),
      toDate: new Date(`${input.toDate}T00:00:00.000Z`),
      reason: input.reason?.trim() || null,
    },
  });

  return {
    id: leave.id,
    instructorId: leave.instructorId,
    instructorName: instructor.name,
    fromDate: leave.fromDate.toISOString().slice(0, 10),
    toDate: leave.toDate.toISOString().slice(0, 10),
    reason: leave.reason,
    createdAt: leave.createdAt.toISOString(),
  };
}

export async function deleteInstructorLeave(leaveId: string) {
  const existing = await prisma.instructorLeave.findUnique({
    where: { id: leaveId },
    select: { id: true },
  });
  if (!existing) {
    throw new AppError("NOT_FOUND", 404, "We could not find that leave record.");
  }
  await prisma.instructorLeave.delete({ where: { id: existing.id } });
  return { deleted: true };
}

export async function listInstructorLeaves(session: Session) {
  const [leaves, schedule, instructors, upcomingLessons] = await Promise.all([
    prisma.instructorLeave.findMany({
      where:
        session.role === "INSTRUCTOR" && session.instructorId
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
  const firstAffected = affectedLessons[0];
  if (firstAffected) {
    const minStart = firstAffected.startsAt;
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
      : leaves.map((leave) => ({
          instructorId: leave.instructorId,
          fromDate: leave.fromDate,
          toDate: leave.toDate,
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
          (leave) =>
            leave.instructorId === inst.id &&
            leave.fromDate.getTime() <= dateMs &&
            leave.toDate.getTime() >= dateMs
        );
        if (onLeave) return false;
        const { instStartMs, instEndMs } = getInstructorWindowMs(
          lesson.startsAt,
          inst.workStart,
          inst.workEnd,
          schedule
        );
        if (startMs < instStartMs || endMs > instEndMs) return false;
        const busy = busyLessons.some(
          (item) =>
            item.instructorId === inst.id &&
            item.startsAt.getTime() < endMs &&
            item.endsAt.getTime() > startMs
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

  return {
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
  };
}
