import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { submitPracticeAttemptSchema } from "@/server/progress/schemas";
import { listPracticeAttempts, submitPracticeAttempt } from "@/server/progress/service";

export const GET = withErrors(async (req: Request) => {
  const session = await requireSession(["LEARNER", "OWNER", "STAFF"]);
  const requestedLearnerId = new URL(req.url).searchParams.get("learnerId") ?? undefined;
  return ok(await listPracticeAttempts(requestedLearnerId, session));
});

export const POST = withErrors(async (req: Request) => {
  const session = await requireSession(["LEARNER"]);
  const input = submitPracticeAttemptSchema.parse(await req.json());
  return ok(await submitPracticeAttempt(input, session), 201);
});
