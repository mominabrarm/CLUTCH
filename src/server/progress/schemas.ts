import { z } from "zod";

export const createProgressNoteSchema = z.object({
  lessonId: z.string().min(1),
  skills: z.array(z.string().trim().min(1)).min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});

export const listProgressNotesQuerySchema = z.object({
  learnerId: z.string().min(1),
});

export type CreateProgressNoteInput = z.infer<typeof createProgressNoteSchema>;
export type ListProgressNotesQuery = z.infer<typeof listProgressNotesQuerySchema>;
