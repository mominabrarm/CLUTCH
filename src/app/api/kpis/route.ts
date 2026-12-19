import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { kpiQuerySchema } from "@/server/analytics/schemas";
import { getKpis } from "@/server/analytics/service";

export const GET = withErrors(async (req: Request) => {
  await requireSession(["OWNER"]);
  const url = new URL(req.url);
  const input = kpiQuerySchema.parse({
    range: url.searchParams.get("range") ?? "today",
  });
  return ok(await getKpis(input.range));
});
