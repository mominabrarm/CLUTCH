import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { deleteInstructorLeave } from "@/server/scheduling/service";

export const DELETE = withErrors(
  async (_req: Request, context: { params: { leaveId: string } }) => {
    await requireSession(["OWNER", "STAFF"]);
    return ok(await deleteInstructorLeave(context.params.leaveId));
  }
);
