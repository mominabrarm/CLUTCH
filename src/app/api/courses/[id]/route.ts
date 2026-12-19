import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { updateCourseSchema } from "@/server/catalog/schemas";
import { updateCourse } from "@/server/catalog/service";

export const PATCH = withErrors(async (req: Request, context: { params: { id: string } }) => {
  await requireSession(["OWNER"]);
  const input = updateCourseSchema.parse(await req.json());
  return ok(await updateCourse(context.params.id, input));
});
