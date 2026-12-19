import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { bookLessonSchema, lessonsQuerySchema } from "@/server/scheduling/schemas";
import { bookLesson, listLessons } from "@/server/scheduling/service";

export const GET = withErrors(async (req: Request) => {
  const session = await requireSession(["OWNER", "STAFF", "INSTRUCTOR", "LEARNER"]);
  const query = Object.fromEntries(
    Array.from(new URL(req.url).searchParams.entries()).filter(([, value]) => value !== "")
  );
  const input = lessonsQuerySchema.parse(query);
  return ok(await listLessons(input, session));
});

export const POST = withErrors(async (req: Request) => {
  const session = await requireSession(["OWNER", "STAFF", "LEARNER"]);
  const input = bookLessonSchema.parse(await req.json());
  return ok(await bookLesson(input, session), 201);
});
