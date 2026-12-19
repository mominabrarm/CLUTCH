import { cookies } from "next/headers";
import { AppError } from "@/lib/errors";
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  signSessionToken,
  verifySessionToken,
} from "@/lib/auth/jwt";
import type { Role, Session } from "@/lib/auth/jwt";

export type { Role, Session };

function buildCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

export async function createSession(session: Session): Promise<void> {
  const token = await signSessionToken(session);
  cookies().set(SESSION_COOKIE_NAME, token, buildCookieOptions(SESSION_TTL_SECONDS));
}

export async function clearSession(): Promise<void> {
  cookies().set(SESSION_COOKIE_NAME, "", buildCookieOptions(0));
}

async function getSession(): Promise<Session | null> {
  const token = cookies().get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }
  return verifySessionToken(token);
}

export async function requireSession(roles: Role[]): Promise<Session> {
  const session = await getSession();
  if (!session) {
    throw new AppError("UNAUTHENTICATED", 401, "Authentication required");
  }
  if (!roles.includes(session.role)) {
    throw new AppError("FORBIDDEN", 403, "You do not have permission to access this resource");
  }
  return session;
}
