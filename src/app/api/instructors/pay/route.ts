import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { getInstructorPayReport } from "@/server/analytics/service";

export const GET = withErrors(async () => {
  await requireSession(["OWNER"]);
  return ok(await getInstructorPayReport());
});
