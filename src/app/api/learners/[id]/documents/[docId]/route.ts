import { requireSession } from "@/lib/auth/session";
import { withErrors } from "@/lib/http";
import { getLearnerDocumentFile } from "@/server/learners/service";

export const GET = withErrors(
  async (_req: Request, context: { params: { id: string; docId: string } }) => {
    const session = await requireSession(["OWNER", "STAFF", "LEARNER"]);
    const doc = await getLearnerDocumentFile(context.params.id, context.params.docId, session);
    const body = new Uint8Array(doc.bytes);
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": doc.mimeType,
        "Content-Disposition": `inline; filename="${doc.fileName.replace(/["\r\n]/g, "_")}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  }
);
