import { ok, withErrors } from "@/lib/http";
import { getSharedReport } from "@/server/analytics/service";

export const GET = withErrors(async (_req: Request, context: { params: { token: string } }) => {
  return ok(await getSharedReport(context.params.token));
});
