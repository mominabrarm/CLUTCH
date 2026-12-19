import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { completeLesson } from "@/server/scheduling/service";

export const POST = withErrors(async (_req: Request, context: { params: { id: string } }) => {
  const session = await requireSession(["INSTRUCTOR", "OWNER"]);
  return ok(await completeLesson(context.params.id, session));
});
