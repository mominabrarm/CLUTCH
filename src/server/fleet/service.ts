import { Prisma, Vehicle, VehicleStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type {
  CreateVehicleInput,
  UpdateVehicleInput,
  UpdateVehicleStatusInput,
} from "@/server/fleet/schemas";

const ALLOWED_VEHICLE_TRANSITIONS: Record<VehicleStatus, VehicleStatus[]> = {
  AVAILABLE: ["IN_SERVICE", "BREAKDOWN"],
  IN_SERVICE: ["AVAILABLE", "BREAKDOWN"],
  BREAKDOWN: ["IN_SERVICE"],
};

export type VehicleDto = {
  id: string;
  registration: string;
  type: string;
  isDualControl: boolean;
  insuranceDueOn: string;
  serviceDueOn: string;
  status: string;
  hasOpenAlert: boolean;
  createdAt: string;
  updatedAt: string;
};

function toVehicleDto(vehicle: Vehicle): VehicleDto {
  return {
    id: vehicle.id,
    registration: vehicle.registration,
    type: vehicle.type,
    isDualControl: vehicle.isDualControl,
    insuranceDueOn: vehicle.insuranceDueOn.toISOString(),
    serviceDueOn: vehicle.serviceDueOn.toISOString(),
    status: vehicle.status,
    hasOpenAlert: vehicle.hasOpenAlert,
    createdAt: vehicle.createdAt.toISOString(),
    updatedAt: vehicle.updatedAt.toISOString(),
  };
}

function parseDueDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00.000Z`);
  }
  return new Date(value);
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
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
        type: input.type,
        isDualControl: input.isDualControl ?? true,
        insuranceDueOn: parseDueDate(input.insuranceDueOn),
        serviceDueOn: parseDueDate(input.serviceDueOn),
        status: "AVAILABLE",
        hasOpenAlert: false,
      },
    });
    return toVehicleDto(vehicle);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("VALIDATION_FAILED", 400, "Vehicle registration already exists");
    }
    throw error;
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
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.isDualControl !== undefined ? { isDualControl: input.isDualControl } : {}),
        ...(input.insuranceDueOn !== undefined
          ? { insuranceDueOn: parseDueDate(input.insuranceDueOn) }
          : {}),
        ...(input.serviceDueOn !== undefined
          ? { serviceDueOn: parseDueDate(input.serviceDueOn) }
          : {}),
      },
    });
    return toVehicleDto(updated);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("VALIDATION_FAILED", 400, "Vehicle registration already exists");
    }
    throw error;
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
      },
    });
    if (claimed.count === 0) {
      throw new AppError("ILLEGAL_TRANSITION", 409, "Vehicle status changed concurrently");
    }

    return tx.vehicle.findUniqueOrThrow({ where: { id: existing.id } });
  });

  return toVehicleDto(updated);
}

export async function reportBreakdown(vehicleId: string): Promise<VehicleDto> {
  return transitionVehicleStatus(vehicleId, { status: "BREAKDOWN" });
}
