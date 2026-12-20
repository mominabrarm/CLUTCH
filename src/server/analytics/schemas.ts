import { z } from "zod";

export const kpiQuerySchema = z.object({
  range: z.enum(["today", "week", "month"]),
});

export const createReportShareSchema = z.object({
  range: z.enum(["today", "week", "month"]),
});

export type KpiRange = z.infer<typeof kpiQuerySchema>["range"];
export type CreateReportShareInput = z.infer<typeof createReportShareSchema>;
