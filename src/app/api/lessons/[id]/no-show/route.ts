import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { markNoShow } from "@/server/scheduling/service";

export const POST = withErrors(async (_req: Request, context: { params: { id: string } }) => {
  const session = await requireSession(["INSTRUCTOR", "OWNER"]);
  return ok(await markNoShow(context.params.id, session));
});
