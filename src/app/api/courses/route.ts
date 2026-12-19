import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { createCourseSchema } from "@/server/catalog/schemas";
import { createCourse, listCourses } from "@/server/catalog/service";

export const GET = withErrors(async () => {
  await requireSession(["OWNER", "STAFF", "INSTRUCTOR", "LEARNER"]);
  return ok(await listCourses());
});

export const POST = withErrors(async (req: Request) => {
  await requireSession(["OWNER"]);
  const input = createCourseSchema.parse(await req.json());
  return ok(await createCourse(input), 201);
});
