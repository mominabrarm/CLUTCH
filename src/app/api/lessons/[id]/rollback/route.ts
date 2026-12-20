import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { rollbackLesson } from "@/server/scheduling/service";

export const POST = withErrors(async (_req: Request, context: { params: { id: string } }) => {
  const session = await requireSession(["INSTRUCTOR", "OWNER"]);
  return ok(await rollbackLesson(context.params.id, session));
});
