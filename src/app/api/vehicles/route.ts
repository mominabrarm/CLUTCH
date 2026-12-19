import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { createVehicleSchema } from "@/server/fleet/schemas";
import { createVehicle, listVehicles } from "@/server/fleet/service";

export const GET = withErrors(async () => {
  await requireSession(["OWNER", "STAFF", "INSTRUCTOR", "LEARNER"]);
  return ok(await listVehicles());
});

export const POST = withErrors(async (req: Request) => {
  await requireSession(["OWNER"]);
  const input = createVehicleSchema.parse(await req.json());
  return ok(await createVehicle(input), 201);
});
