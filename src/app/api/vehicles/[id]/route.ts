import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { updateVehicleSchema } from "@/server/fleet/schemas";
import { updateVehicle } from "@/server/fleet/service";

export const PATCH = withErrors(async (req: Request, context: { params: { id: string } }) => {
  await requireSession(["OWNER"]);
  const input = updateVehicleSchema.parse(await req.json());
  return ok(await updateVehicle(context.params.id, input));
});
