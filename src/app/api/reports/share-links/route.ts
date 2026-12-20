import { randomBytes } from "node:crypto";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { ok, withErrors } from "@/lib/http";

const SHARE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const createReportShareSchema = z.object({
  range: z.enum(["today", "week", "month"]),
});

export const POST = withErrors(async (req: Request) => {
  await requireSession(["OWNER"]);
  const input = createReportShareSchema.parse(await req.json());
  const token = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + SHARE_TTL_MS);

  await prisma.reportShareLink.create({
    data: {
      token,
      range: input.range,
      expiresAt,
    },
  });

  return ok(
    {
      token,
      url: `/share/report/${token}`,
      range: input.range,
      expiresAt: expiresAt.toISOString(),
    },
    201
  );
});
