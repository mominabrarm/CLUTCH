import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { markEnquiryLostSchema } from "@/server/enquiries/schemas";
import { markEnquiryLost } from "@/server/enquiries/service";

export const PATCH = withErrors(
  async (req: Request, context: { params: { id: string } }) => {
    await requireSession(["OWNER", "STAFF"]);
    const input = markEnquiryLostSchema.parse(await req.json());
    return ok(await markEnquiryLost(context.params.id, input));
  }
);
