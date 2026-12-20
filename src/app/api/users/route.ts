import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { createUserSchema } from "@/server/identity/schemas";
import { createUser, listUsers } from "@/server/identity/service";

export const GET = withErrors(async () => {
  await requireSession(["OWNER"]);
  return ok(await listUsers());
});

export const POST = withErrors(async (req: Request) => {
  await requireSession(["OWNER"]);
  const input = createUserSchema.parse(await req.json());
  return ok(await createUser(input), 201);
});
