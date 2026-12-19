import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { createVehicleCostSchema } from "@/server/fleet/schemas";
import { listVehicleCosts, recordVehicleCost } from "@/server/fleet/service";

export const GET = withErrors(async (_req: Request, context: { params: { id: string } }) => {
  await requireSession(["OWNER", "STAFF"]);
  return ok(await listVehicleCosts(context.params.id));
});

export const POST = withErrors(async (req: Request, context: { params: { id: string } }) => {
  await requireSession(["OWNER", "STAFF"]);
  const input = createVehicleCostSchema.parse(await req.json());
  return ok(await recordVehicleCost(context.params.id, input), 201);
});
