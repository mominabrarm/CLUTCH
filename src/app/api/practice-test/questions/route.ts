import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import {
  PRACTICE_PASS_MARK,
  PRACTICE_READY_MARK,
  PRACTICE_TEST_LENGTH,
  pickRandomPracticeQuestions,
} from "@/lib/practice-questions";

export const GET = withErrors(async () => {
  await requireSession(["LEARNER", "OWNER", "STAFF"]);
  return ok({
    questions: pickRandomPracticeQuestions(PRACTICE_TEST_LENGTH),
    total: PRACTICE_TEST_LENGTH,
    passMark: PRACTICE_PASS_MARK,
    readyMark: PRACTICE_READY_MARK,
  });
});
