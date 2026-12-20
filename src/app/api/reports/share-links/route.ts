import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { createReportShareSchema } from "@/server/analytics/schemas";
import { createReportShareLink } from "@/server/analytics/service";

export const POST = withErrors(async (req: Request) => {
  await requireSession(["OWNER"]);
  const input = createReportShareSchema.parse(await req.json());
  return ok(await createReportShareLink(input), 201);
});
