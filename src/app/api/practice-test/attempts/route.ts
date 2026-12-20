import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { ok, withErrors } from "@/lib/http";
import {
  PRACTICE_PASS_MARK,
  PRACTICE_READY_MARK,
  PRACTICE_TEST_LENGTH,
  computeReadyForLlTest,
  gradePracticeAttempt,
} from "@/lib/practice-questions";

const submitAttemptSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().trim().min(1),
        selectedIndex: z.number().int().min(0).max(3),
      })
    )
    .length(PRACTICE_TEST_LENGTH, `Please answer all ${PRACTICE_TEST_LENGTH} questions.`),
});

export const GET = withErrors(async (req: Request) => {
  const session = await requireSession(["LEARNER", "OWNER", "STAFF"]);
  const requestedLearnerId = new URL(req.url).searchParams.get("learnerId") ?? undefined;
  const learnerId =
    session.role === "LEARNER" ? session.learnerId : requestedLearnerId;

  if (!learnerId) {
    throw new AppError("VALIDATION_FAILED", 400, "Learner ID is required.");
  }
  if (session.role === "LEARNER" && requestedLearnerId && requestedLearnerId !== session.learnerId) {
    throw new AppError("FORBIDDEN", 403, "You can only view your own practice test history.");
  }

  const attempts = await prisma.practiceAttempt.findMany({
    where: { learnerId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      score: true,
      total: true,
      passed: true,
      createdAt: true,
    },
  });

  return ok({
    items: attempts.map((item) => ({
      id: item.id,
      score: item.score,
      total: item.total,
      passed: item.passed,
      createdAt: item.createdAt.toISOString(),
    })),
    readyForLlTest: computeReadyForLlTest(attempts),
    passMark: PRACTICE_PASS_MARK,
    readyMark: PRACTICE_READY_MARK,
  });
});

export const POST = withErrors(async (req: Request) => {
  const session = await requireSession(["LEARNER"]);
  if (!session.learnerId) {
    throw new AppError("FORBIDDEN", 403, "No learner profile is linked to this account.");
  }
  const input = submitAttemptSchema.parse(await req.json());
  const graded = gradePracticeAttempt(input.answers);
  if (graded.total !== PRACTICE_TEST_LENGTH) {
    throw new AppError(
      "VALIDATION_FAILED",
      400,
      `Please submit ${PRACTICE_TEST_LENGTH} valid unique questions.`
    );
  }

  const attempt = await prisma.practiceAttempt.create({
    data: {
      learnerId: session.learnerId,
      score: graded.score,
      total: graded.total,
      passed: graded.passed,
      answers: input.answers,
    },
    select: {
      id: true,
      score: true,
      total: true,
      passed: true,
      createdAt: true,
    },
  });

  const recentAttempts = await prisma.practiceAttempt.findMany({
    where: { learnerId: session.learnerId },
    orderBy: { createdAt: "desc" },
    take: 2,
    select: { score: true, total: true },
  });

  return ok(
    {
      attempt: {
        id: attempt.id,
        score: attempt.score,
        total: attempt.total,
        passed: attempt.passed,
        createdAt: attempt.createdAt.toISOString(),
      },
      results: graded.results,
      readyForLlTest: computeReadyForLlTest(recentAttempts),
    },
    201
  );
});
