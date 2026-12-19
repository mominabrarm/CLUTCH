import { clearSession, requireSession } from "@/lib/auth/session";
import { withErrors } from "@/lib/http";

export const POST = withErrors(async () => {
  await requireSession(["OWNER", "STAFF", "INSTRUCTOR", "LEARNER"], {
    allowPasswordChangePending: true,
  });
  await clearSession();
  return new Response(null, { status: 204 });
});
