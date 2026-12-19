import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { slotsQuerySchema } from "@/server/scheduling/schemas";
import { findFreeSlots } from "@/server/scheduling/service";

export const GET = withErrors(async (req: Request) => {
  const session = await requireSession(["OWNER", "STAFF", "INSTRUCTOR", "LEARNER"]);
  const query = Object.fromEntries(
    Array.from(new URL(req.url).searchParams.entries()).filter(([, value]) => value !== "")
  );
  const input = slotsQuerySchema.parse(query);
  return ok(await findFreeSlots(input, session));
});
