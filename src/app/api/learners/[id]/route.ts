import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { updateLearnerSchema } from "@/server/learners/schemas";
import { getLearnerById, updateLearner } from "@/server/learners/service";

export const GET = withErrors(async (_req: Request, context: { params: { id: string } }) => {
  const session = await requireSession(["OWNER", "STAFF", "INSTRUCTOR", "LEARNER"]);
  return ok(await getLearnerById(context.params.id, session));
});

export const PATCH = withErrors(async (req: Request, context: { params: { id: string } }) => {
  const session = await requireSession(["OWNER", "STAFF"]);
  const input = updateLearnerSchema.parse(await req.json());
  return ok(await updateLearner(context.params.id, input, session));
});
