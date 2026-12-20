import { z } from "zod";
import {
  lessonDurationSchema,
  nonNegativeMoneySchema,
  nullableGstinSchema,
  positiveMoneySchema,
  schoolPhoneSchema,
} from "@/lib/validation";
import { parseHhmmMinutes } from "@/lib/work-hours";

export const createCourseSchema = z.object({
  name: z.string().trim().min(1).max(120),
  vehicleType: z.enum(["CAR", "SCOOTER"]),
  price: positiveMoneySchema,
  lessonCount: z.number().int().positive(),
  lessonMinutes: lessonDurationSchema,
  extraLessonPrice: positiveMoneySchema,
  includesLicenceService: z.boolean().optional(),
});

export const updateCourseSchema = createCourseSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

const hhmmTime = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Expected HH:MM time in 24-hour format");

export const updateInstructorSchema = z
  .object({
    gender: z.enum(["FEMALE", "MALE", "OTHER"]).optional(),
    workStart: hhmmTime.optional(),
    workEnd: hhmmTime.optional(),
    hourlyRate: nonNegativeMoneySchema.optional(),
    status: z.enum(["ACTIVE", "ON_LEAVE"]).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  })
  .refine(
    (data) => {
      if (data.workStart !== undefined && data.workEnd !== undefined) {
        return data.workEnd > data.workStart;
      }
      return true;
    },
    { message: "Finishes work must be after starts work.", path: ["workEnd"] }
  )
  .refine(
    (data) => {
      if (data.workStart !== undefined && data.workEnd !== undefined) {
        return parseHhmmMinutes(data.workEnd) - parseHhmmMinutes(data.workStart) >= 60;
      }
      return true;
    },
    { message: "Work hours must be at least 1 hour.", path: ["workEnd"] }
  );

export const updateSchoolProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    address: z.string().trim().min(1).max(300).optional(),
    phone: schoolPhoneSchema.optional(),
    email: z.preprocess((value) => {
      if (typeof value !== "string") return value;
      const trimmed = value.trim();
      return trimmed === "" ? null : trimmed;
    }, z.string().email().max(120).nullable().optional()),
    gstin: nullableGstinSchema,
    openTime: hhmmTime.optional(),
    closeTime: hhmmTime.optional(),
    slotStepMinutes: z
      .number()
      .int()
      .refine(
        (value) => value === 15 || value === 30 || value === 60,
        "Lesson start step must be 15, 30, or 60 minutes."
      )
      .optional(),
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
    { message: "Opening time must be earlier than closing time.", path: ["closeTime"] }
  );

export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type UpdateInstructorInput = z.infer<typeof updateInstructorSchema>;
export type UpdateSchoolProfileInput = z.infer<typeof updateSchoolProfileSchema>;
