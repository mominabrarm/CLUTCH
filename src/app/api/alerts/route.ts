import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { getAlerts } from "@/server/analytics/service";

export const GET = withErrors(async () => {
  await requireSession(["OWNER", "STAFF"]);
  return ok(await getAlerts());
});
