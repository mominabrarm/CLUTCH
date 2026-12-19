import { requireSession } from "@/lib/auth/session";
import { withErrors } from "@/lib/http";
import { kpiQuerySchema } from "@/server/analytics/schemas";
import { exportKpisCsv } from "@/server/analytics/service";

export const GET = withErrors(async (req: Request) => {
  await requireSession(["OWNER"]);
  const url = new URL(req.url);
  const input = kpiQuerySchema.parse({
    range: url.searchParams.get("range") ?? "today",
  });
  const csv = await exportKpisCsv(input.range);
  return new Response(csv, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="clutch-kpis-${input.range}.csv"`,
    },
  });
});
