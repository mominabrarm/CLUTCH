import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { issueInvoice } from "@/server/billing/service";

export const POST = withErrors(
  async (_req: Request, context: { params: { id: string } }) => {
    await requireSession(["OWNER", "STAFF"]);
    return ok(await issueInvoice(context.params.id));
  }
);
