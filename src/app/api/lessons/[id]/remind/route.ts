import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { remindLessonSchema } from "@/server/scheduling/schemas";
import { markLessonReminded } from "@/server/scheduling/service";

export const POST = withErrors(async (req: Request, context: { params: { id: string } }) => {
  await requireSession(["OWNER", "STAFF"]);
  const text = await req.text();
  const rawBody: unknown = text.trim() ? JSON.parse(text) : undefined;
  const input = remindLessonSchema.parse(rawBody);
  return ok(await markLessonReminded(context.params.id, input?.reminded ?? true));
});
