import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { getInvoiceById } from "@/server/billing/service";

export const GET = withErrors(
  async (_req: Request, context: { params: { id: string } }) => {
    const session = await requireSession(["OWNER", "STAFF", "LEARNER"]);
    return ok(await getInvoiceById(context.params.id, session));
  }
);
