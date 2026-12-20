import { z } from "zod";
import { lessonDurationSchema } from "@/lib/validation";

const isoDateTime = z.string().datetime({ offset: true });
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");

export const slotsQuerySchema = z.object({
  learnerId: z.string().min(1).optional(),
  date: dateOnly,
});

export const availabilityQuerySchema = z.object({
  learnerId: z.string().min(1).optional(),
  startsAt: isoDateTime,
  durationMinutes: z.coerce.number().optional(),
  femaleOnly: z.enum(["true", "false", "1", "0"]).optional(),
});

export const lessonsQuerySchema = z.object({
  from: z.union([isoDateTime, dateOnly]).optional(),
  to: z.union([isoDateTime, dateOnly]).optional(),
  learnerId: z.string().min(1).optional(),
  instructorId: z.string().min(1).optional(),
});

export const bookLessonSchema = z.object({
  learnerId: z.string().min(1),
  instructorId: z.string().min(1),
  vehicleId: z.string().min(1),
  startsAt: isoDateTime,
  durationMinutes: lessonDurationSchema.optional(),
  pickupAddress: z.string().trim().min(1).max(300).optional(),
  isTrial: z.boolean().optional(),
  allowAnyInstructorGender: z.boolean().optional(),
});

export const moveLessonSchema = z
  .object({
    startsAt: isoDateTime.optional(),
    durationMinutes: lessonDurationSchema.optional(),
    instructorId: z.string().min(1).optional(),
    vehicleId: z.string().min(1).optional(),
  })
  .refine(
    (data) =>
      data.startsAt !== undefined ||
      data.durationMinutes !== undefined ||
      data.instructorId !== undefined ||
      data.vehicleId !== undefined,
    { message: "At least one field must be provided to move a lesson" }
  );

export const remindLessonSchema = z
  .object({
    reminded: z.boolean().default(true),
  })
  .optional();

export const createLeaveSchema = z
  .object({
    fromDate: dateOnly,
    toDate: dateOnly,
    reason: z.string().trim().max(300).optional(),
  })
  .refine((data) => data.toDate >= data.fromDate, {
    message: "End date must be on or after the start date.",
    path: ["toDate"],
  });

export type SlotsQueryInput = z.infer<typeof slotsQuerySchema>;
export type AvailabilityQueryInput = z.infer<typeof availabilityQuerySchema>;
export type LessonsQueryInput = z.infer<typeof lessonsQuerySchema>;
export type BookLessonInput = z.infer<typeof bookLessonSchema>;
export type MoveLessonInput = z.infer<typeof moveLessonSchema>;
export type CreateLeaveInput = z.infer<typeof createLeaveSchema>;
