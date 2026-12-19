import { z } from "zod";

const decimalAmount = z.preprocess(
  (value) => (typeof value === "number" ? String(value) : value),
  z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Expected decimal amount with up to 2 decimals")
);

export const createCourseSchema = z.object({
  name: z.string().trim().min(1).max(120),
  vehicleType: z.enum(["CAR", "SCOOTER"]),
  price: decimalAmount,
  lessonCount: z.number().int().positive(),
  lessonMinutes: z.number().int().positive(),
  extraLessonPrice: decimalAmount,
  includesLicenceService: z.boolean().optional(),
});

export const updateCourseSchema = createCourseSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export const updateInstructorSchema = z
  .object({
    gender: z.enum(["FEMALE", "MALE", "OTHER"]).optional(),
    shift: z.enum(["MORNING", "EVENING"]).optional(),
    status: z.enum(["ACTIVE", "ON_LEAVE"]).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type UpdateInstructorInput = z.infer<typeof updateInstructorSchema>;
