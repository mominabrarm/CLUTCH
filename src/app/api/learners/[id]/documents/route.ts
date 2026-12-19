import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { extractDocumentFields, uploadDocumentsSchema } from "@/server/learners/schemas";
import { uploadLearnerDocuments } from "@/server/learners/service";

export const POST = withErrors(
  async (req: Request, context: { params: { id: string } }) => {
    await requireSession(["OWNER", "STAFF"]);
    const formData = await req.formData();
    const input = uploadDocumentsSchema.parse(extractDocumentFields(formData));
    return ok(await uploadLearnerDocuments(context.params.id, input));
  },
);
