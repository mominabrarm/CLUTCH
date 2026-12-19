import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { moveLessonSchema } from "@/server/scheduling/schemas";
import { moveLesson } from "@/server/scheduling/service";

export const PATCH = withErrors(async (req: Request, context: { params: { id: string } }) => {
  const session = await requireSession(["OWNER", "STAFF", "LEARNER"]);
  const input = moveLessonSchema.parse(await req.json());
  return ok(await moveLesson(context.params.id, input, session));
});
