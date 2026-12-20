import { z } from "zod";
import { PRACTICE_TEST_LENGTH } from "@/lib/practice-questions";

export const createProgressNoteSchema = z.object({
  lessonId: z.string().min(1),
  skills: z.array(z.string().trim().min(1)).min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});

export const listProgressNotesQuerySchema = z.object({
  learnerId: z.string().min(1),
});

export const submitPracticeAttemptSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().trim().min(1),
        selectedIndex: z.number().int().min(0).max(3),
      })
    )
    .length(PRACTICE_TEST_LENGTH, `Please answer all ${PRACTICE_TEST_LENGTH} questions.`),
});

export type CreateProgressNoteInput = z.infer<typeof createProgressNoteSchema>;
export type ListProgressNotesQuery = z.infer<typeof listProgressNotesQuerySchema>;
export type SubmitPracticeAttemptInput = z.infer<typeof submitPracticeAttemptSchema>;
