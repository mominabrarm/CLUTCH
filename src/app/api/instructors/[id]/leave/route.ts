import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { ok, withErrors } from "@/lib/http";

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format.");

const createLeaveSchema = z
  .object({
    fromDate: dateOnly,
    toDate: dateOnly,
    reason: z.string().trim().max(300).optional(),
  })
  .refine((data) => data.toDate >= data.fromDate, {
    message: "End date must be on or after the start date.",
    path: ["toDate"],
  });

export const POST = withErrors(async (req: Request, context: { params: { id: string } }) => {
  await requireSession(["OWNER", "STAFF"]);
  const input = createLeaveSchema.parse(await req.json());
  const instructor = await prisma.instructor.findUnique({
    where: { id: context.params.id },
    select: { id: true, name: true },
  });
  if (!instructor) {
    throw new AppError("NOT_FOUND", 404, "We could not find that instructor.");
  }

  const leave = await prisma.instructorLeave.create({
    data: {
      instructorId: instructor.id,
      fromDate: new Date(`${input.fromDate}T00:00:00.000Z`),
      toDate: new Date(`${input.toDate}T00:00:00.000Z`),
      reason: input.reason?.trim() || null,
    },
  });

  return ok(
    {
      id: leave.id,
      instructorId: leave.instructorId,
      instructorName: instructor.name,
      fromDate: leave.fromDate.toISOString().slice(0, 10),
      toDate: leave.toDate.toISOString().slice(0, 10),
      reason: leave.reason,
      createdAt: leave.createdAt.toISOString(),
    },
    201
  );
});
