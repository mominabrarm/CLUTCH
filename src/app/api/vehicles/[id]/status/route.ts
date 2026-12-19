import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { updateVehicleStatusSchema } from "@/server/fleet/schemas";
import { transitionVehicleStatus } from "@/server/fleet/service";

export const PATCH = withErrors(async (req: Request, context: { params: { id: string } }) => {
  await requireSession(["OWNER", "STAFF"]);
  const input = updateVehicleStatusSchema.parse(await req.json());
  return ok(await transitionVehicleStatus(context.params.id, input));
});
