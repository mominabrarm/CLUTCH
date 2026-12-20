import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { createLearnerSchema, listLearnersQuerySchema } from "@/server/learners/schemas";
import { createLearner, listLearners } from "@/server/learners/service";

export const GET = withErrors(async (req: Request) => {
  await requireSession(["OWNER", "STAFF", "INSTRUCTOR"]);
  const searchParams = new URL(req.url).searchParams;
  const query = listLearnersQuerySchema.parse({
    q: searchParams.get("q") ?? undefined,
    llReady: searchParams.get("llReady") ?? undefined,
  });
  return ok(await listLearners(query));
});

export const POST = withErrors(async (req: Request) => {
  await requireSession(["OWNER", "STAFF"]);
  const input = createLearnerSchema.parse(await req.json());
  return ok(await createLearner(input), 201);
});
