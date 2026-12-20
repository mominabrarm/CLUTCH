import { z } from "zod";
import {
  loginIdentifierSchema,
  mobilePhoneSchema,
  optionalEmailSchema,
  optionalGstinSchema,
  passwordSchema,
  schoolPhoneSchema,
  signupSchema,
} from "@/lib/validation";
import { parseHhmmMinutes } from "@/lib/work-hours";

export const loginSchema = z.object({
  identifier: loginIdentifierSchema,
  password: z.string().min(1, "Password is required"),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: passwordSchema,
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "New password must be different from current password",
    path: ["newPassword"],
  });

const hhmmTime = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM format");

export const createUserSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(120),
    phone: mobilePhoneSchema,
    email: optionalEmailSchema,
    role: z.enum(["STAFF", "INSTRUCTOR"]),
    password: passwordSchema,
    gender: z.enum(["FEMALE", "MALE", "OTHER"]).optional(),
    workStart: hhmmTime.optional(),
    workEnd: hhmmTime.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role !== "INSTRUCTOR") {
      return;
    }
    if (!data.gender) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Gender is required for instructors",
        path: ["gender"],
      });
    }
    if (!data.workStart) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Start time is required for instructors",
        path: ["workStart"],
      });
    }
    if (!data.workEnd) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Finish time is required for instructors",
        path: ["workEnd"],
      });
    }
    if (data.workStart && data.workEnd) {
      if (data.workEnd <= data.workStart) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Finishes work must be after starts work.",
          path: ["workEnd"],
        });
      } else if (parseHhmmMinutes(data.workEnd) - parseHhmmMinutes(data.workStart) < 60) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Work hours must be at least 1 hour.",
          path: ["workEnd"],
        });
      }
    }
  });

export const setupSchoolSchema = z.object({
  schoolName: z.string().trim().min(1, "School name is required").max(120),
  schoolAddress: z.string().trim().min(1, "School address is required").max(300),
  schoolPhone: schoolPhoneSchema,
  gstin: optionalGstinSchema,
  name: z.string().trim().min(1, "Name is required").max(120),
  phone: mobilePhoneSchema,
  email: optionalEmailSchema,
  password: passwordSchema,
});

export { signupSchema };
export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type SetupSchoolInput = z.infer<typeof setupSchoolSchema>;
