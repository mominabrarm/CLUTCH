import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { recordPaymentSchema } from "@/server/billing/schemas";
import { recordPayment } from "@/server/billing/service";

export const POST = withErrors(
  async (req: Request, context: { params: { id: string } }) => {
    await requireSession(["OWNER", "STAFF"]);
    const input = recordPaymentSchema.parse(await req.json());
    return ok(await recordPayment(context.params.id, input));
  }
);
