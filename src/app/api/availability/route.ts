import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { availabilityQuerySchema } from "@/server/scheduling/schemas";
import { getAvailability } from "@/server/scheduling/service";

export const GET = withErrors(async (req: Request) => {
  const session = await requireSession(["OWNER", "STAFF", "INSTRUCTOR", "LEARNER"]);
  const query = Object.fromEntries(
    Array.from(new URL(req.url).searchParams.entries()).filter(([, value]) => value !== "")
  );
  const input = availabilityQuerySchema.parse(query);
  return ok(await getAvailability(input, session));
});
