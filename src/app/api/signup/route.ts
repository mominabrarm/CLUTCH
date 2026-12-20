import { createSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { listCourses } from "@/server/catalog/service";
import { signupSchema } from "@/server/identity/schemas";
import { signupLearner } from "@/server/identity/service";

export const dynamic = "force-dynamic";

export const GET = withErrors(async () => {
  return ok(await listCourses());
});

export const POST = withErrors(async (req: Request) => {
  const input = signupSchema.parse(await req.json());
  const result = await signupLearner(input);
  await createSession(result.session, req);
  return ok(
    {
      user: result.user,
      learnerId: result.learnerId,
      enquiryId: result.enquiryId,
      message: result.message,
    },
    201
  );
});
