import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { listInstructors } from "@/server/catalog/service";

export const GET = withErrors(async () => {
  await requireSession(["OWNER", "STAFF", "INSTRUCTOR", "LEARNER"]);
  return ok(await listInstructors());
});
