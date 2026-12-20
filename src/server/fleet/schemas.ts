import { z } from "zod";
import { parseDateInputToIstIso, positiveMoneySchema } from "@/lib/validation";

const isoDateOrDateTime = z
  .string()
  .trim()
  .refine((value) => parseDateInputToIstIso(value) !== null, "Enter a valid date.");

const plateRegistration = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .refine(
    (value) => value.length >= 3 && value.length <= 30,
    "Registration must be between 3 and 30 characters."
  );

export const createVehicleSchema = z.object({
  registration: plateRegistration,
  nickname: z.string().trim().min(1, "Enter a vehicle nickname.").max(40),
  makeModel: z.string().trim().max(80).optional(),
  type: z.enum(["CAR", "SCOOTER"]),
  isDualControl: z.boolean().optional(),
  insuranceDueOn: isoDateOrDateTime,
  serviceDueOn: isoDateOrDateTime,
});

export const updateVehicleSchema = z
  .object({
    registration: plateRegistration.optional(),
    nickname: z.string().trim().min(1, "Enter a vehicle nickname.").max(40).optional(),
    makeModel: z.union([z.string().trim().max(80), z.null()]).optional(),
    type: z.enum(["CAR", "SCOOTER"]).optional(),
    isDualControl: z.boolean().optional(),
    insuranceDueOn: isoDateOrDateTime.optional(),
    serviceDueOn: isoDateOrDateTime.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export const updateVehicleStatusSchema = z.object({
  status: z.enum(["AVAILABLE", "IN_SERVICE", "BREAKDOWN"]),
});

export const createVehicleCostSchema = z.object({
  type: z.enum(["FUEL", "SERVICE", "INSURANCE", "REPAIR", "FINE"]),
  amount: positiveMoneySchema,
  occurredAt: isoDateOrDateTime,
  note: z.string().trim().min(1).max(300).optional(),
});

export type CreateVehicleInput = z.infer<typeof createVehicleSchema>;
export type UpdateVehicleInput = z.infer<typeof updateVehicleSchema>;
export type UpdateVehicleStatusInput = z.infer<typeof updateVehicleStatusSchema>;
export type CreateVehicleCostInput = z.infer<typeof createVehicleCostSchema>;
