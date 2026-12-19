import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { convertLearnerSchema } from "@/server/learners/schemas";
import { convertLearner } from "@/server/learners/service";

export const POST = withErrors(
  async (req: Request, context: { params: { id: string } }) => {
    await requireSession(["OWNER", "STAFF"]);
    const input = convertLearnerSchema.parse(await req.json());
    return ok(await convertLearner(context.params.id, input), 201);
  },
);
