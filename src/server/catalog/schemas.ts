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

const hhmmTime = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Expected HH:MM time in 24-hour format");

export const updateSchoolProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    address: z.string().trim().min(1).max(300).optional(),
    phone: z.string().trim().min(5).max(30).optional(),
    email: z.string().trim().email().max(120).nullable().optional(),
    gstin: z.string().trim().min(1).max(30).nullable().optional(),
    openTime: hhmmTime.optional(),
    closeTime: hhmmTime.optional(),
    slotStepMinutes: z
      .number()
      .int()
      .refine((value) => value === 15 || value === 30, "Slot step must be 15 or 30 minutes")
      .optional(),
    morningShiftEnd: hhmmTime.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  })
  .refine(
    (data) => {
      if (data.openTime !== undefined && data.closeTime !== undefined) {
        return data.openTime < data.closeTime;
      }
      return true;
    },
    { message: "Opening time must be earlier than closing time." }
  )
  .refine(
    (data) => {
      if (
        data.openTime !== undefined &&
        data.closeTime !== undefined &&
        data.morningShiftEnd !== undefined
      ) {
        return data.morningShiftEnd > data.openTime && data.morningShiftEnd < data.closeTime;
      }
      return true;
    },
    { message: "Morning shift end must be between opening and closing times." }
  );

export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type UpdateInstructorInput = z.infer<typeof updateInstructorSchema>;
export type UpdateSchoolProfileInput = z.infer<typeof updateSchoolProfileSchema>;
