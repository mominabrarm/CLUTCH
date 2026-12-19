import { z } from "zod";

const moneyStringSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Enter a valid amount with up to 2 decimal places");

export const createInvoiceSchema = z.object({
  enrollmentId: z.string().trim().min(1, "Enrollment is required"),
  govtFeeAmount: moneyStringSchema.optional(),
});

export const listInvoicesQuerySchema = z.object({
  learnerId: z.string().trim().min(1).optional(),
  status: z.enum(["DRAFT", "ISSUED", "PART_PAID", "PAID"]).optional(),
});

export const recordPaymentSchema = z.object({
  amount: moneyStringSchema,
  method: z.enum(["CASH", "CARD", "UPI"]),
});

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type ListInvoicesQuery = z.infer<typeof listInvoicesQuerySchema>;
export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;
