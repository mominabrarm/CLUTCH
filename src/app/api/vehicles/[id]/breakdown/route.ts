import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { reportBreakdown } from "@/server/fleet/service";

export const POST = withErrors(async (_req: Request, context: { params: { id: string } }) => {
  await requireSession(["OWNER", "STAFF", "INSTRUCTOR"]);
  return ok(await reportBreakdown(context.params.id));
});
