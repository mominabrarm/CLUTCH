import { clearSession, requireSession } from "@/lib/auth/session";
import { withErrors } from "@/lib/http";

export const POST = withErrors(async (req: Request) => {
  await requireSession(["OWNER", "STAFF", "INSTRUCTOR", "LEARNER"], {
    allowPasswordChangePending: true,
  });
  await clearSession(req);
  return new Response(null, { status: 204 });
});
