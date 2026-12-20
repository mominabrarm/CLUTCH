import { clearSession } from "@/lib/auth/session";
import { withErrors } from "@/lib/http";

export const POST = withErrors(async (req: Request) => {
  await clearSession(req);
  return new Response(null, { status: 204 });
});
