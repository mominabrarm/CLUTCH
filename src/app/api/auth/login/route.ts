import { createSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { loginSchema } from "@/server/identity/schemas";
import { loginUser } from "@/server/identity/service";

export const POST = withErrors(async (req: Request) => {
  const input = loginSchema.parse(await req.json());
  const result = await loginUser(input);
  await createSession(result.session, req, { rememberMe: input.rememberMe });
  return ok({ user: result.user });
});
