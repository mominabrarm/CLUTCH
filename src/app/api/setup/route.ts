import { createSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { setupSchoolSchema } from "@/server/identity/schemas";
import { setupSchool } from "@/server/identity/service";

export const POST = withErrors(async (req: Request) => {
  const input = setupSchoolSchema.parse(await req.json());
  const result = await setupSchool(input);
  await createSession(result.session, req);
  return ok({ user: result.user, school: result.school }, 201);
});
