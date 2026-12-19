import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { createInvoiceSchema, listInvoicesQuerySchema } from "@/server/billing/schemas";
import { createDraftInvoice, listInvoices } from "@/server/billing/service";

export const GET = withErrors(async (req: Request) => {
  const session = await requireSession(["OWNER", "STAFF", "LEARNER"]);
  const searchParams = new URL(req.url).searchParams;
  const query = listInvoicesQuerySchema.parse({
    learnerId: searchParams.get("learnerId") ?? undefined,
    status: searchParams.get("status") ?? undefined,
  });
  return ok(await listInvoices(query, session));
});

export const POST = withErrors(async (req: Request) => {
  await requireSession(["OWNER", "STAFF"]);
  const input = createInvoiceSchema.parse(await req.json());
  return ok(await createDraftInvoice(input), 201);
});
