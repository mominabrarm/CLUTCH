import { z } from "zod";
import {
  getDateOfBirthError,
  llrNumberSchema,
  mobilePhoneSchema,
  optionalDateOfBirthSchema,
  optionalLlrIssueDateSchema,
} from "@/lib/validation";

export const createEnquirySchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(120),
    phone: mobilePhoneSchema,
    source: z.enum(["CALL", "WALK_IN", "WHATSAPP"]),
    vehicleType: z.enum(["CAR", "SCOOTER"]),
    dateOfBirth: optionalDateOfBirthSchema,
    llrNumber: llrNumberSchema,
    llrIssueDate: optionalLlrIssueDateSchema,
    pickupAddress: z.string().trim().max(300).optional(),
    prefersWomanInstructor: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.dateOfBirth) {
      const dobError = getDateOfBirthError(data.dateOfBirth, data.vehicleType);
      if (dobError) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: dobError,
          path: ["dateOfBirth"],
        });
      }
    }
  });

export const listEnquiriesQuerySchema = z.object({
  status: z.enum(["NEW", "TRIAL_BOOKED", "CONVERTED", "LOST"]).optional(),
});

export const markEnquiryLostSchema = z.object({
  status: z.literal("LOST"),
  lostReason: z.string().trim().min(1, "Lost reason is required").max(300),
});

export type CreateEnquiryInput = z.infer<typeof createEnquirySchema>;
export type ListEnquiriesQuery = z.infer<typeof listEnquiriesQuerySchema>;
export type MarkEnquiryLostInput = z.infer<typeof markEnquiryLostSchema>;
