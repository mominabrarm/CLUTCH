import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { getVehicleRescueLessons, rescueVehicleLessons } from "@/server/fleet/service";

const rescueBodySchema = z
  .object({
    lessonId: z.string().trim().min(1).optional(),
    targetVehicleId: z.string().trim().min(1).optional(),
    moveAll: z.boolean().optional(),
  })
  .refine((data) => data.moveAll === true || Boolean(data.lessonId), {
    message: "Choose a lesson to move or select Move all.",
  });

export const GET = withErrors(async (_req: Request, context: { params: { id: string } }) => {
  await requireSession(["OWNER", "STAFF"]);
  return ok(await getVehicleRescueLessons(context.params.id));
});

export const POST = withErrors(async (req: Request, context: { params: { id: string } }) => {
  const session = await requireSession(["OWNER", "STAFF"]);
  const input = rescueBodySchema.parse(await req.json());
  return ok(await rescueVehicleLessons(context.params.id, input, session));
});
