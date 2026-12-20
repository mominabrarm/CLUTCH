import { Prisma, Vehicle, VehicleStatus } from "@prisma/client";
import type { Session } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { publish } from "@/lib/events";
import type {
  CreateVehicleCostInput,
  CreateVehicleInput,
  UpdateVehicleInput,
  UpdateVehicleStatusInput,
} from "@/server/fleet/schemas";
import {
  listFutureScheduledLessonsForVehicle,
  moveLesson,
  type LessonDto,
} from "@/server/scheduling/service";

const ALLOWED_VEHICLE_TRANSITIONS: Record<VehicleStatus, VehicleStatus[]> = {
  AVAILABLE: ["IN_SERVICE", "BREAKDOWN"],
  IN_SERVICE: ["AVAILABLE", "BREAKDOWN"],
  BREAKDOWN: ["IN_SERVICE"],
};

type VehicleDto = {
  id: string;
  registration: string;
  nickname: string | null;
  makeModel: string | null;
  vehicleName: string;
  type: string;
  isDualControl: boolean;
  insuranceDueOn: string;
  serviceDueOn: string;
  status: string;
  hasOpenAlert: boolean;
  breakdownCount: number;
  createdAt: string;
  updatedAt: string;
};

type BreakdownReportDto = VehicleDto & {
  affectedLessons: LessonDto[];
};

type TracedFineDto = {
  lessonId: string;
  instructorName: string;
  learnerName: string;
};

type VehicleCostDto = {
  id: string;
  vehicleId: string;
  type: string;
  amount: string;
  occurredAt: string;
  note: string | null;
  tracedLessonId: string | null;
  createdAt: string;
  updatedAt: string;
  traced?: TracedFineDto | null;
};

type VehicleCostWithTrace = Prisma.VehicleCostGetPayload<{
  include: {
    tracedLesson: {
      include: {
        instructor: { select: { name: true } };
        learner: { select: { name: true } };
      };
    };
  };
}>;

function vehicleDisplayName(vehicle: { nickname: string | null; registration: string }): string {
  return vehicle.nickname ?? vehicle.registration;
}

function toVehicleDto(vehicle: Vehicle): VehicleDto {
  return {
    id: vehicle.id,
    registration: vehicle.registration,
    nickname: vehicle.nickname,
    makeModel: vehicle.makeModel,
    vehicleName: vehicleDisplayName(vehicle),
    type: vehicle.type,
    isDualControl: vehicle.isDualControl,
    insuranceDueOn: vehicle.insuranceDueOn.toISOString(),
    serviceDueOn: vehicle.serviceDueOn.toISOString(),
    status: vehicle.status,
    hasOpenAlert: vehicle.hasOpenAlert,
    breakdownCount: vehicle.breakdownCount,
    createdAt: vehicle.createdAt.toISOString(),
    updatedAt: vehicle.updatedAt.toISOString(),
  };
}

function toVehicleCostDto(cost: VehicleCostWithTrace): VehicleCostDto {
  const base: VehicleCostDto = {
    id: cost.id,
    vehicleId: cost.vehicleId,
    type: cost.type,
    amount: cost.amount.toFixed(2),
    occurredAt: cost.occurredAt.toISOString(),
    note: cost.note,
    tracedLessonId: cost.tracedLessonId,
    createdAt: cost.createdAt.toISOString(),
    updatedAt: cost.updatedAt.toISOString(),
  };
  if (cost.type !== "FINE") {
    return base;
  }
  return {
    ...base,
    traced: cost.tracedLesson
      ? {
          lessonId: cost.tracedLesson.id,
          instructorName: cost.tracedLesson.instructor.name,
          learnerName: cost.tracedLesson.learner.name,
        }
      : null,
  };
}

function parseDateValue(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00.000Z`);
  }
  return new Date(value);
}

function getUniqueTargetFields(error: unknown): string[] | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
    return null;
  }
  const target = error.meta?.target;
  if (Array.isArray(target)) {
    return target.filter((value): value is string => typeof value === "string");
  }
  if (typeof target === "string") {
    return [target];
  }
  return [];
}

function throwVehicleUniqueError(error: unknown, nickname?: string): never {
  const fields = getUniqueTargetFields(error);
  if (!fields) {
    throw error;
  }
  if (fields.some((field) => field.includes("nickname")) && nickname) {
    throw new AppError("VALIDATION_FAILED", 400, `Another vehicle is already called ${nickname}.`);
  }
  throw new AppError("VALIDATION_FAILED", 400, "Vehicle registration already exists");
}

export async function listVehicles(): Promise<{ items: VehicleDto[] }> {
  const vehicles = await prisma.vehicle.findMany({
    orderBy: [{ registration: "asc" }],
  });
  return { items: vehicles.map(toVehicleDto) };
}

export async function createVehicle(input: CreateVehicleInput): Promise<VehicleDto> {
  try {
    const vehicle = await prisma.vehicle.create({
      data: {
        registration: input.registration.toUpperCase(),
        nickname: input.nickname,
        makeModel: input.makeModel?.trim() || null,
        type: input.type,
        isDualControl: input.isDualControl ?? true,
        insuranceDueOn: parseDateValue(input.insuranceDueOn),
        serviceDueOn: parseDateValue(input.serviceDueOn),
        status: "AVAILABLE",
        hasOpenAlert: false,
      },
    });
    return toVehicleDto(vehicle);
  } catch (error) {
    throwVehicleUniqueError(error, input.nickname);
  }
}

export async function updateVehicle(
  vehicleId: string,
  input: UpdateVehicleInput
): Promise<VehicleDto> {
  const existing = await prisma.vehicle.findUnique({ where: { id: vehicleId } });
  if (!existing) {
    throw new AppError("NOT_FOUND", 404, "Vehicle not found");
  }

  try {
    const updated = await prisma.vehicle.update({
      where: { id: vehicleId },
      data: {
        ...(input.registration !== undefined
          ? { registration: input.registration.toUpperCase() }
          : {}),
        ...(input.nickname !== undefined ? { nickname: input.nickname } : {}),
        ...(input.makeModel !== undefined ? { makeModel: input.makeModel?.trim() || null } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.isDualControl !== undefined ? { isDualControl: input.isDualControl } : {}),
        ...(input.insuranceDueOn !== undefined
          ? { insuranceDueOn: parseDateValue(input.insuranceDueOn) }
          : {}),
        ...(input.serviceDueOn !== undefined
          ? { serviceDueOn: parseDateValue(input.serviceDueOn) }
          : {}),
      },
    });
    return toVehicleDto(updated);
  } catch (error) {
    throwVehicleUniqueError(error, input.nickname);
  }
}

export async function transitionVehicleStatus(
  vehicleId: string,
  input: UpdateVehicleStatusInput
): Promise<VehicleDto> {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.vehicle.findUnique({ where: { id: vehicleId } });
    if (!existing) {
      throw new AppError("NOT_FOUND", 404, "Vehicle not found");
    }

    const allowed = ALLOWED_VEHICLE_TRANSITIONS[existing.status];
    if (!allowed.includes(input.status)) {
      throw new AppError(
        "ILLEGAL_TRANSITION",
        409,
        `Cannot transition vehicle from ${existing.status} to ${input.status}`
      );
    }

    let nextHasOpenAlert = existing.hasOpenAlert;
    if (input.status === "BREAKDOWN") {
      nextHasOpenAlert = true;
    } else if (input.status === "AVAILABLE") {
      nextHasOpenAlert = false;
    }

    const claimed = await tx.vehicle.updateMany({
      where: { id: existing.id, status: existing.status },
      data: {
        status: input.status,
        hasOpenAlert: nextHasOpenAlert,
        ...(input.status === "BREAKDOWN" ? { breakdownCount: { increment: 1 } } : {}),
      },
    });
    if (claimed.count === 0) {
      throw new AppError("ILLEGAL_TRANSITION", 409, "Vehicle status changed concurrently");
    }

    return tx.vehicle.findUniqueOrThrow({ where: { id: existing.id } });
  });

  try {
    const upcomingLessons = await prisma.lesson.findMany({
      where: {
        vehicleId: updated.id,
        status: "SCHEDULED",
        startsAt: { gt: new Date() },
      },
      select: { instructorId: true, learnerId: true },
    });
    const instructorIds = Array.from(new Set(upcomingLessons.map((lesson) => lesson.instructorId)));
    const learnerIds = Array.from(new Set(upcomingLessons.map((lesson) => lesson.learnerId)));
    const displayName = vehicleDisplayName(updated);
    const message =
      updated.status === "BREAKDOWN"
        ? `${displayName} broke down.`
        : updated.status === "IN_SERVICE"
          ? `${displayName} moved to service.`
          : `${displayName} is now available.`;
    publish({
      type: "vehicle.status_changed",
      at: new Date().toISOString(),
      vehicleId: updated.id,
      instructorIds,
      learnerIds,
      message,
    });
  } catch {
    // Keep the committed status change successful even if notification lookup fails.
  }

  return toVehicleDto(updated);
}

export async function reportBreakdown(vehicleId: string): Promise<BreakdownReportDto> {
  const vehicle = await transitionVehicleStatus(vehicleId, { status: "BREAKDOWN" });
  const affectedLessons = await listFutureScheduledLessonsForVehicle(vehicleId);
  return { ...vehicle, affectedLessons };
}

export async function listVehicleCosts(
  vehicleId: string
): Promise<{ items: VehicleCostDto[]; total: string }> {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    select: { id: true },
  });
  if (!vehicle) {
    throw new AppError("NOT_FOUND", 404, "Vehicle not found");
  }

  const costs = await prisma.vehicleCost.findMany({
    where: { vehicleId },
    include: {
      tracedLesson: {
        include: {
          instructor: { select: { name: true } },
          learner: { select: { name: true } },
        },
      },
    },
    orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
  });

  const total = costs.reduce((sum, cost) => sum.add(cost.amount), new Prisma.Decimal(0));
  return {
    items: costs.map(toVehicleCostDto),
    total: total.toFixed(2),
  };
}

export async function recordVehicleCost(
  vehicleId: string,
  input: CreateVehicleCostInput
): Promise<VehicleCostDto> {
  const amount = new Prisma.Decimal(input.amount);
  if (amount.lte(0)) {
    throw new AppError("VALIDATION_FAILED", 400, "Amount must be greater than 0");
  }
  const occurredAt = parseDateValue(input.occurredAt);

  const created = await prisma.$transaction(async (tx) => {
    const vehicle = await tx.vehicle.findUnique({
      where: { id: vehicleId },
      select: { id: true },
    });
    if (!vehicle) {
      throw new AppError("NOT_FOUND", 404, "Vehicle not found");
    }

    let tracedLessonId: string | null = null;
    if (input.type === "FINE") {
      const matched = await tx.lesson.findFirst({
        where: {
          vehicleId,
          status: { in: ["COMPLETED", "SCHEDULED", "NO_SHOW"] },
          startsAt: { lte: occurredAt },
          endsAt: { gt: occurredAt },
        },
        select: { id: true },
      });
      tracedLessonId = matched?.id ?? null;
    }

    return tx.vehicleCost.create({
      data: {
        vehicleId,
        type: input.type,
        amount,
        occurredAt,
        note: input.note ?? null,
        tracedLessonId,
      },
      include: {
        tracedLesson: {
          include: {
            instructor: { select: { name: true } },
            learner: { select: { name: true } },
          },
        },
      },
    });
  });

  return toVehicleCostDto(created);
}

export type RescueLessonDto = {
  id: string;
  learnerId: string;
  learnerName: string;
  learnerPhone: string;
  instructorId: string;
  instructorName: string;
  vehicleId: string;
  vehicleName: string;
  vehicleRegistration: string;
  vehicleType: string;
  startsAt: string;
  endsAt: string;
  freeVehicles: Array<{
    id: string;
    registration: string;
    vehicleName: string;
    makeModel: string | null;
  }>;
};

export async function getVehicleRescueLessons(vehicleId: string): Promise<{
  vehicle: VehicleDto;
  items: RescueLessonDto[];
}> {
  const vehicle = await prisma.vehicle.findUnique({ where: { id: vehicleId } });
  if (!vehicle) {
    throw new AppError("NOT_FOUND", 404, "Vehicle not found");
  }

  const [futureLessons, candidateVehicles] = await Promise.all([
    prisma.lesson.findMany({
      where: {
        vehicleId,
        status: "SCHEDULED",
        startsAt: { gt: new Date() },
      },
      include: {
        learner: { select: { name: true, phone: true } },
        instructor: { select: { name: true } },
      },
      orderBy: [{ startsAt: "asc" }, { createdAt: "asc" }],
    }),
    prisma.vehicle.findMany({
      where: {
        id: { not: vehicleId },
        type: vehicle.type,
        status: "AVAILABLE",
      },
      orderBy: { registration: "asc" },
      select: { id: true, registration: true, nickname: true, makeModel: true },
    }),
  ]);

  let busyLessons: Array<{ vehicleId: string; startsAt: Date; endsAt: Date }> = [];
  if (futureLessons.length > 0 && candidateVehicles.length > 0) {
    const minStart = futureLessons[0]!.startsAt;
    const maxEnd = new Date(Math.max(...futureLessons.map((lesson) => lesson.endsAt.getTime())));
    busyLessons = await prisma.lesson.findMany({
      where: {
        vehicleId: { in: candidateVehicles.map((v) => v.id) },
        status: { in: ["SCHEDULED", "COMPLETED", "NO_SHOW"] },
        startsAt: { lt: maxEnd },
        endsAt: { gt: minStart },
      },
      select: { vehicleId: true, startsAt: true, endsAt: true },
    });
  }

  const items: RescueLessonDto[] = futureLessons.map((lesson) => {
    const startMs = lesson.startsAt.getTime();
    const endMs = lesson.endsAt.getTime();
    const freeVehicles = candidateVehicles
      .filter(
        (candidate) =>
          !busyLessons.some(
            (busy) =>
              busy.vehicleId === candidate.id &&
              busy.startsAt.getTime() < endMs &&
              busy.endsAt.getTime() > startMs
          )
      )
      .map((candidate) => ({
        id: candidate.id,
        registration: candidate.registration,
        vehicleName: candidate.nickname ?? candidate.registration,
        makeModel: candidate.makeModel,
      }));

    return {
      id: lesson.id,
      learnerId: lesson.learnerId,
      learnerName: lesson.learner.name,
      learnerPhone: lesson.learner.phone,
      instructorId: lesson.instructorId,
      instructorName: lesson.instructor.name,
      vehicleId: vehicle.id,
      vehicleName: vehicleDisplayName(vehicle),
      vehicleRegistration: vehicle.registration,
      vehicleType: vehicle.type,
      startsAt: lesson.startsAt.toISOString(),
      endsAt: lesson.endsAt.toISOString(),
      freeVehicles,
    };
  });

  return { vehicle: toVehicleDto(vehicle), items };
}

export async function rescueVehicleLessons(
  vehicleId: string,
  input: { lessonId?: string; targetVehicleId?: string; moveAll?: boolean },
  session: Session
): Promise<{
  moved: Array<{
    lessonId: string;
    learnerName: string;
    startsAt: string;
    vehicleId: string;
    vehicleName: string;
  }>;
  failed: Array<{
    lessonId: string;
    learnerName: string;
    startsAt: string;
    reason: string;
  }>;
}> {
  const { items } = await getVehicleRescueLessons(vehicleId);
  const targets = input.moveAll
    ? items
    : items.filter((item) => item.id === input.lessonId);

  if (targets.length === 0) {
    if (!input.moveAll && input.lessonId) {
      throw new AppError("NOT_FOUND", 404, "We could not find that future lesson on this vehicle.");
    }
    return { moved: [], failed: [] };
  }

  const moved: Array<{
    lessonId: string;
    learnerName: string;
    startsAt: string;
    vehicleId: string;
    vehicleName: string;
  }> = [];
  const failed: Array<{
    lessonId: string;
    learnerName: string;
    startsAt: string;
    reason: string;
  }> = [];

  const assignedByVehicle = new Map<string, Array<{ startMs: number; endMs: number }>>();

  for (const lesson of targets) {
    const startMs = new Date(lesson.startsAt).getTime();
    const endMs = new Date(lesson.endsAt).getTime();

    const pickVehicleId = (): string | null => {
      if (input.targetVehicleId && !input.moveAll) {
        return input.targetVehicleId;
      }
      const chosen = lesson.freeVehicles.find((candidate) => {
        const reserved = assignedByVehicle.get(candidate.id) ?? [];
        return !reserved.some((slot) => slot.startMs < endMs && slot.endMs > startMs);
      });
      return chosen?.id ?? null;
    };

    const chosenVehicleId = pickVehicleId();
    if (!chosenVehicleId) {
      const reason = `No free ${lesson.vehicleType === "CAR" ? "car" : "scooter"} available at this time.`;
      if (!input.moveAll) {
        throw new AppError("VALIDATION_FAILED", 422, reason);
      }
      failed.push({
        lessonId: lesson.id,
        learnerName: lesson.learnerName,
        startsAt: lesson.startsAt,
        reason,
      });
      continue;
    }

    try {
      const updated = await moveLesson(lesson.id, { vehicleId: chosenVehicleId }, session);
      const list = assignedByVehicle.get(chosenVehicleId) ?? [];
      list.push({ startMs, endMs });
      assignedByVehicle.set(chosenVehicleId, list);
      moved.push({
        lessonId: updated.id,
        learnerName: updated.learnerName,
        startsAt: updated.startsAt,
        vehicleId: updated.vehicleId,
        vehicleName: updated.vehicleName,
      });
    } catch (error) {
      if (!input.moveAll) {
        throw error;
      }
      const reason =
        error instanceof AppError
          ? error.message
          : "Could not move this lesson due to a scheduling constraint.";
      failed.push({
        lessonId: lesson.id,
        learnerName: lesson.learnerName,
        startsAt: lesson.startsAt,
        reason,
      });
    }
  }

  return { moved, failed };
}
