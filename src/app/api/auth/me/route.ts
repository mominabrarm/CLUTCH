import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { getCurrentUser } from "@/server/identity/service";

export const GET = withErrors(async () => {
  const session = await requireSession(["OWNER", "STAFF", "INSTRUCTOR", "LEARNER"], {
    allowPasswordChangePending: true,
  });
  return ok(await getCurrentUser(session));
});
