import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { recordTestResultSchema } from "@/server/licence/schemas";
import { recordLicenceTestResult } from "@/server/licence/service";

export const POST = withErrors(
  async (req: Request, context: { params: { id: string } }) => {
    await requireSession(["OWNER", "STAFF"]);
    const input = recordTestResultSchema.parse(await req.json());
    return ok(await recordLicenceTestResult(context.params.id, input));
  }
);
