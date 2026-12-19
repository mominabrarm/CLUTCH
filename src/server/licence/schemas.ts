import { z } from "zod";

export const bookLicenceTestSchema = z.object({
  testDate: z
    .string()
    .trim()
    .refine((value) => !Number.isNaN(Date.parse(value)), "Enter a valid test date"),
  vehicleId: z.string().trim().min(1).optional(),
});

export const recordTestResultSchema = z.object({
  result: z.enum(["PASSED", "FAILED"]),
});

export type BookLicenceTestInput = z.infer<typeof bookLicenceTestSchema>;
export type RecordTestResultInput = z.infer<typeof recordTestResultSchema>;
