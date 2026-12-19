import { ok, withErrors } from "@/lib/http";
import { getSetupStatus } from "@/server/identity/service";

export const dynamic = "force-dynamic";

export const GET = withErrors(async () => {
  return ok(await getSetupStatus());
});
