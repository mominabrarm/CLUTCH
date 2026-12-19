import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { updateInstructorSchema } from "@/server/catalog/schemas";
import { updateInstructor } from "@/server/catalog/service";

export const PATCH = withErrors(async (req: Request, context: { params: { id: string } }) => {
  await requireSession(["OWNER"]);
  const input = updateInstructorSchema.parse(await req.json());
  return ok(await updateInstructor(context.params.id, input));
});
