import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { createUserSchema } from "@/server/identity/schemas";
import { createUser } from "@/server/identity/service";

export const POST = withErrors(async (req: Request) => {
  await requireSession(["OWNER"]);
  const input = createUserSchema.parse(await req.json());
  return ok(await createUser(input), 201);
});
