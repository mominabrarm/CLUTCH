import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { signEnrollmentSchema } from "@/server/learners/schemas";
import { signEnrollment } from "@/server/learners/service";

export const POST = withErrors(async (req: Request, context: { params: { id: string } }) => {
  const session = await requireSession(["LEARNER", "OWNER", "STAFF"]);
  const input = signEnrollmentSchema.parse(await req.json());
  return ok(await signEnrollment(context.params.id, input, session));
});
