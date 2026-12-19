import { requireSession } from "@/lib/auth/session";
import { ok, withErrors } from "@/lib/http";
import { updateSchoolProfileSchema } from "@/server/catalog/schemas";
import { getSchoolProfile, updateSchoolProfile } from "@/server/catalog/service";

export const GET = withErrors(async () => {
  await requireSession(["OWNER", "STAFF", "INSTRUCTOR", "LEARNER"]);
  return ok(await getSchoolProfile());
});

export const PATCH = withErrors(async (req: Request) => {
  await requireSession(["OWNER"]);
  const input = updateSchoolProfileSchema.parse(await req.json());
  return ok(await updateSchoolProfile(input));
});
