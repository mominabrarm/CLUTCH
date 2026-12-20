import { ok, withErrors } from "@/lib/http";
import { getPublicSchoolProfile } from "@/server/catalog/service";

export const dynamic = "force-dynamic";

export const GET = withErrors(async () => {
  return ok(await getPublicSchoolProfile());
});
