import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { ok, withErrors } from "@/lib/http";

const remindSchema = z
  .object({
    reminded: z.boolean().default(true),
  })
  .optional();

export const POST = withErrors(async (req: Request, context: { params: { id: string } }) => {
  await requireSession(["OWNER", "STAFF"]);
  let rawBody: unknown = undefined;
  const text = await req.text();
  if (text.trim()) {
    rawBody = JSON.parse(text);
  }
  const input = remindSchema.parse(rawBody);
  const reminded = input?.reminded ?? true;

  const existing = await prisma.lesson.findUnique({
    where: { id: context.params.id },
    select: { id: true },
  });
  if (!existing) {
    throw new AppError("NOT_FOUND", 404, "We could not find that lesson.");
  }

  const updated = await prisma.lesson.update({
    where: { id: existing.id },
    data: { remindedAt: reminded ? new Date() : null },
    select: { id: true, remindedAt: true },
  });

  return ok({
    id: updated.id,
    remindedAt: updated.remindedAt ? updated.remindedAt.toISOString() : null,
  });
});
