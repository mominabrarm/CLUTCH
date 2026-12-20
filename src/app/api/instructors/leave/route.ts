import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { listInstructorLeaves } from "@/server/scheduling/service";

export const GET = withErrors(async () => {
  const session = await requireSession(["OWNER", "STAFF", "INSTRUCTOR"]);
  return ok(await listInstructorLeaves(session));
});
