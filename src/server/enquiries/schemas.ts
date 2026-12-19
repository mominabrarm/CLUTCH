import { z } from "zod";

export const createEnquirySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s-]{10,20}$/, "Enter a valid phone number"),
  source: z.enum(["CALL", "WALK_IN", "WHATSAPP"]),
  vehicleType: z.enum(["CAR", "SCOOTER"]),
  llrIssueDate: z
    .string()
    .trim()
    .refine((value) => !Number.isNaN(Date.parse(value)), "Enter a valid date")
    .optional(),
  pickupAddress: z.string().trim().max(300).optional(),
  prefersWomanInstructor: z.boolean().default(false),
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
