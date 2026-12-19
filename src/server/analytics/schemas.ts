import { z } from "zod";

export const kpiQuerySchema = z.object({
  range: z.enum(["today", "week", "month"]),
});

export type KpiRange = z.infer<typeof kpiQuerySchema>["range"];
