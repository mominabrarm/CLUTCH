import { requireSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { ok, withErrors } from "@/lib/http";

export const DELETE = withErrors(
  async (_req: Request, context: { params: { leaveId: string } }) => {
    await requireSession(["OWNER", "STAFF"]);
    const existing = await prisma.instructorLeave.findUnique({
      where: { id: context.params.leaveId },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError("NOT_FOUND", 404, "We could not find that leave record.");
    }
    await prisma.instructorLeave.delete({ where: { id: existing.id } });
    return ok({ deleted: true });
  }
);
