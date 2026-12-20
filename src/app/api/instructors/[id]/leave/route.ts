import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { createLeaveSchema } from "@/server/scheduling/schemas";
import { createInstructorLeave } from "@/server/scheduling/service";

export const POST = withErrors(async (req: Request, context: { params: { id: string } }) => {
  await requireSession(["OWNER", "STAFF"]);
  const input = createLeaveSchema.parse(await req.json());
  return ok(await createInstructorLeave(context.params.id, input), 201);
});
