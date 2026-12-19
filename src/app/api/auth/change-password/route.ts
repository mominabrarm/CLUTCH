import { requireSession } from "@/lib/auth/session";
import { withErrors } from "@/lib/http";
import { changePasswordSchema } from "@/server/identity/schemas";
import { changePassword } from "@/server/identity/service";

export const POST = withErrors(async (req: Request) => {
  const session = await requireSession(["OWNER", "STAFF", "INSTRUCTOR", "LEARNER"], {
    allowPasswordChangePending: true,
  });
  const input = changePasswordSchema.parse(await req.json());
  await changePassword(input, session);
  return new Response(null, { status: 204 });
});
