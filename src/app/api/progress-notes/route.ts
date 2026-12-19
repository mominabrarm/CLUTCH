import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import {
  createProgressNoteSchema,
  listProgressNotesQuerySchema,
} from "@/server/progress/schemas";
import { createProgressNote, listProgressNotes } from "@/server/progress/service";

export const POST = withErrors(async (req: Request) => {
  const session = await requireSession(["INSTRUCTOR"]);
  const body: unknown = await req.json();
  const input = createProgressNoteSchema.parse(body);
  const note = await createProgressNote(input, session);
  return ok(note, 201);
});

export const GET = withErrors(async (req: Request) => {
  const session = await requireSession(["OWNER", "STAFF", "INSTRUCTOR", "LEARNER"]);
  const url = new URL(req.url);
  const input = listProgressNotesQuerySchema.parse({
    learnerId: url.searchParams.get("learnerId") ?? "",
  });
  return ok(await listProgressNotes(input, session));
});
