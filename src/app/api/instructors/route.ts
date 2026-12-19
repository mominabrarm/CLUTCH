import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { createInstructorSchema } from "@/server/catalog/schemas";
import { createInstructor, listInstructors } from "@/server/catalog/service";

export const GET = withErrors(async () => {
  await requireSession(["OWNER", "STAFF", "INSTRUCTOR", "LEARNER"]);
  return ok(await listInstructors());
});

export const POST = withErrors(async (req: Request) => {
  await requireSession(["OWNER"]);
  const input = createInstructorSchema.parse(await req.json());
  return ok(await createInstructor(input), 201);
});
