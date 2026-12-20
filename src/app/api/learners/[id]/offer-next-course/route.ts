import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { offerNextCourse } from "@/server/enquiries/service";

export const POST = withErrors(async (_req: Request, context: { params: { id: string } }) => {
  await requireSession(["OWNER", "STAFF"]);
  return ok(await offerNextCourse(context.params.id), 201);
});
