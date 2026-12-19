import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { getLearnerById } from "@/server/learners/service";

export const GET = withErrors(
  async (_req: Request, context: { params: { id: string } }) => {
    const session = await requireSession(["OWNER", "STAFF", "INSTRUCTOR", "LEARNER"]);
    return ok(await getLearnerById(context.params.id, session));
  },
);
