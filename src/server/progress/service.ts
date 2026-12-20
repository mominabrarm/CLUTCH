import { Prisma } from "@prisma/client";
import type { Session } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { firstName, publish } from "@/lib/events";
import type { CreateProgressNoteInput, ListProgressNotesQuery } from "@/server/progress/schemas";

export type ProgressNoteDto = {
  id: string;
  lessonId: string;
  skills: string[];
  rating: number;
  comment: string | null;
  lessonStartsAt: string;
  instructorId: string;
  instructorName: string;
  createdAt: string;
  updatedAt: string;
};

export type ProgressNotesResult = {
  items: ProgressNoteDto[];
  isReady: boolean;
};

function computeIsReady(ratingsNewestFirst: number[]): boolean {
  if (ratingsNewestFirst.length < 3) {
    return false;
  }
  return ratingsNewestFirst.slice(0, 3).every((rating) => rating >= 4);
}

export async function createProgressNote(
  input: CreateProgressNoteInput,
  session: Session
): Promise<ProgressNoteDto> {
  if (session.role !== "INSTRUCTOR" || !session.instructorId) {
    throw new AppError("FORBIDDEN", 403, "Only the assigned instructor can write a progress note");
  }

  const lesson = await prisma.lesson.findUnique({
    where: { id: input.lessonId },
    select: {
      id: true,
      learnerId: true,
      instructorId: true,
      startsAt: true,
      learner: { select: { name: true } },
      instructor: { select: { id: true, name: true } },
    },
  });

  if (!lesson) {
    throw new AppError("NOT_FOUND", 404, "Lesson not found");
  }

  if (lesson.instructorId !== session.instructorId) {
    throw new AppError("FORBIDDEN", 403, "You can only write notes for your own lessons");
  }

  try {
    const note = await prisma.progressNote.create({
      data: {
        lessonId: input.lessonId,
        skills: input.skills,
        rating: input.rating,
        comment: input.comment ?? null,
      },
    });

    publish({
      type: "progress_note.added",
      at: new Date().toISOString(),
      learnerId: lesson.learnerId,
      instructorId: lesson.instructor.id,
      message: `${firstName(lesson.instructor.name)} added a progress note for ${firstName(lesson.learner.name)}.`,
    });

    return {
      id: note.id,
      lessonId: note.lessonId,
      skills: note.skills,
      rating: note.rating,
      comment: note.comment,
      lessonStartsAt: lesson.startsAt.toISOString(),
      instructorId: lesson.instructor.id,
      instructorName: lesson.instructor.name,
      createdAt: note.createdAt.toISOString(),
      updatedAt: note.updatedAt.toISOString(),
    };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError(
        "ILLEGAL_TRANSITION",
        409,
        "Progress note already exists for this lesson",
        {
          lessonId: input.lessonId,
        }
      );
    }
    throw error;
  }
}

export async function listProgressNotes(
  query: ListProgressNotesQuery,
  session: Session
): Promise<ProgressNotesResult> {
  if (session.role === "LEARNER" && session.learnerId !== query.learnerId) {
    throw new AppError("FORBIDDEN", 403, "Learners can only view their own progress notes");
  }

  const learner = await prisma.learner.findUnique({
    where: { id: query.learnerId },
    select: { id: true },
  });

  if (!learner) {
    throw new AppError("NOT_FOUND", 404, "Learner not found");
  }

  const notes = await prisma.progressNote.findMany({
    where: { lesson: { learnerId: query.learnerId } },
    orderBy: [{ lesson: { startsAt: "desc" } }, { createdAt: "desc" }],
    include: {
      lesson: {
        select: {
          startsAt: true,
          instructor: { select: { id: true, name: true } },
        },
      },
    },
  });

  const items: ProgressNoteDto[] = notes.map((note) => ({
    id: note.id,
    lessonId: note.lessonId,
    skills: note.skills,
    rating: note.rating,
    comment: note.comment,
    lessonStartsAt: note.lesson.startsAt.toISOString(),
    instructorId: note.lesson.instructor.id,
    instructorName: note.lesson.instructor.name,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
  }));

  const isReady = computeIsReady(notes.map((note) => note.rating));

  return { items, isReady };
}
