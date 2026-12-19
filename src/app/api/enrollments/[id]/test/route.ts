import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { bookLicenceTestSchema } from "@/server/licence/schemas";
import { bookLicenceTest } from "@/server/licence/service";

export const POST = withErrors(
  async (req: Request, context: { params: { id: string } }) => {
    await requireSession(["OWNER", "STAFF"]);
    const input = bookLicenceTestSchema.parse(await req.json());
    return ok(await bookLicenceTest(context.params.id, input), 201);
  }
);
