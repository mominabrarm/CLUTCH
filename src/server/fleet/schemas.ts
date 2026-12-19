import { z } from "zod";

const isoDateOrDateTime = z.union([
  z.string().datetime({ offset: true }),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD or ISO datetime"),
]);

const decimalAmount = z.preprocess(
  (value) => (typeof value === "number" ? String(value) : value),
  z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Expected decimal amount with up to 2 decimals")
);

export const createVehicleSchema = z.object({
  registration: z.string().trim().min(3).max(30),
  type: z.enum(["CAR", "SCOOTER"]),
  isDualControl: z.boolean().optional(),
  insuranceDueOn: isoDateOrDateTime,
  serviceDueOn: isoDateOrDateTime,
});

export const updateVehicleSchema = createVehicleSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export const updateVehicleStatusSchema = z.object({
  status: z.enum(["AVAILABLE", "IN_SERVICE", "BREAKDOWN"]),
});

export const createVehicleCostSchema = z.object({
  type: z.enum(["FUEL", "SERVICE", "INSURANCE", "REPAIR", "FINE"]),
  amount: decimalAmount,
  occurredAt: isoDateOrDateTime,
  note: z.string().trim().min(1).max(300).optional(),
});

export type CreateVehicleInput = z.infer<typeof createVehicleSchema>;
export type UpdateVehicleInput = z.infer<typeof updateVehicleSchema>;
export type UpdateVehicleStatusInput = z.infer<typeof updateVehicleStatusSchema>;
export type CreateVehicleCostInput = z.infer<typeof createVehicleCostSchema>;
