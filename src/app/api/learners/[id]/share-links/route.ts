import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { createShareLink } from "@/server/learners/service";

export const POST = withErrors(
  async (_req: Request, context: { params: { id: string } }) => {
    const session = await requireSession(["OWNER", "STAFF", "LEARNER"]);
    return ok(await createShareLink(context.params.id, session), 201);
  }
);
