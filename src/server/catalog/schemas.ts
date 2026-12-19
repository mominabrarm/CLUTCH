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

const instructorBase = {
  gender: z.enum(["FEMALE", "MALE", "OTHER"]),
  shift: z.enum(["MORNING", "EVENING"]),
  status: z.enum(["ACTIVE", "ON_LEAVE"]).optional(),
};

export const createInstructorSchema = z.union([
  z.object({
    userId: z.string().min(1),
    name: z.string().trim().min(1).max(120).optional(),
    ...instructorBase,
  }),
  z.object({
    name: z.string().trim().min(1).max(120),
    phone: z.string().trim().min(8).max(20),
    email: z.string().trim().email().optional(),
    password: z.string().min(6),
    ...instructorBase,
  }),
]);

export const updateInstructorSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    gender: z.enum(["FEMALE", "MALE", "OTHER"]).optional(),
    shift: z.enum(["MORNING", "EVENING"]).optional(),
    status: z.enum(["ACTIVE", "ON_LEAVE"]).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type CreateInstructorInput = z.infer<typeof createInstructorSchema>;
export type UpdateInstructorInput = z.infer<typeof updateInstructorSchema>;
