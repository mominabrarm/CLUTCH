import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { createEnquirySchema, listEnquiriesQuerySchema } from "@/server/enquiries/schemas";
import { createEnquiry, listEnquiries } from "@/server/enquiries/service";

export const GET = withErrors(async (req: Request) => {
  await requireSession(["OWNER", "STAFF"]);
  const searchParams = new URL(req.url).searchParams;
  const query = listEnquiriesQuerySchema.parse({
    status: searchParams.get("status") ?? undefined,
  });
  return ok(await listEnquiries(query));
});

export const POST = withErrors(async (req: Request) => {
  await requireSession(["OWNER", "STAFF"]);
  const input = createEnquirySchema.parse(await req.json());
  return ok(await createEnquiry(input), 201);
});
