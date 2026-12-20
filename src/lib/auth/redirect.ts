import type { Role } from "@/lib/auth/jwt";

const ROLE_LANDING_PATH: Record<Role, string> = {
  OWNER: "/dashboard",
  STAFF: "/learners",
  INSTRUCTOR: "/today",
  LEARNER: "/my-lessons",
};

export function getLandingRoute(role: Role): string {
  return ROLE_LANDING_PATH[role];
}

export function resolveSafeNextPath(
  nextParam: string | null | undefined,
  fallback: string
): string {
  if (!nextParam) {
    return fallback;
  }
  const trimmed = nextParam.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("\\")
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, "https://clutch.local");
    if (parsed.origin !== "https://clutch.local") {
      return fallback;
    }
    if (parsed.pathname === "/" || parsed.pathname === "/login") {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
