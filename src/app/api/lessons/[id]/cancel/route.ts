import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { cancelLesson } from "@/server/scheduling/service";

export const POST = withErrors(async (_req: Request, context: { params: { id: string } }) => {
  const session = await requireSession(["OWNER", "STAFF", "LEARNER"]);
  return ok(await cancelLesson(context.params.id, session));
});
