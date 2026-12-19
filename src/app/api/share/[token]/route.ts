import { ok, withErrors } from "@/lib/http";
import { getSharedProgressByToken } from "@/server/learners/service";

export const GET = withErrors(
  async (_req: Request, context: { params: { token: string } }) => {
    return ok(await getSharedProgressByToken(context.params.token));
  }
);
