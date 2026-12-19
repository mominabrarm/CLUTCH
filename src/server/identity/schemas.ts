import { z } from "zod";

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Phone or email is required"),
  password: z.string().min(1, "Password is required"),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters")
      .max(128, "New password must be at most 128 characters"),
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "New password must be different from current password",
    path: ["newPassword"],
  });

export const createUserSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(120),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9\s-]{10,20}$/, "Enter a valid phone number"),
    email: z.string().trim().email("Enter a valid email address").optional(),
    role: z.enum(["STAFF", "INSTRUCTOR"]),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(128, "Password must be at most 128 characters"),
    gender: z.enum(["FEMALE", "MALE", "OTHER"]).optional(),
    shift: z.enum(["MORNING", "EVENING"]).optional(),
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
    if (!data.shift) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Shift is required for instructors",
        path: ["shift"],
      });
    }
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
