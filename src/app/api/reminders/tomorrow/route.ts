import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { getTomorrowReminders } from "@/server/scheduling/service";

export const GET = withErrors(async () => {
  await requireSession(["OWNER", "STAFF"]);
  return ok(await getTomorrowReminders());
});
