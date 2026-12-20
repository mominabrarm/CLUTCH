import { z } from "zod";
import { positiveMoneySchema } from "@/lib/validation";

export const createInvoiceSchema = z.object({
  enrollmentId: z.string().trim().min(1, "Enrollment is required"),
  govtFeeAmount: positiveMoneySchema.optional(),
});

export const listInvoicesQuerySchema = z.object({
  learnerId: z.string().trim().min(1).optional(),
  status: z.enum(["DRAFT", "ISSUED", "PART_PAID", "PAID"]).optional(),
});

export const recordPaymentSchema = z.object({
  amount: positiveMoneySchema,
  method: z.enum(["CASH", "CARD", "UPI"]),
});

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type ListInvoicesQuery = z.infer<typeof listInvoicesQuerySchema>;
export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;
