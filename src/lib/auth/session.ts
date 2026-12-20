import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import {
  SESSION_COOKIE_NAME,
  buildClearedCookieOptions,
  buildSessionCookieOptions,
  isHttpsRequest,
  signSessionToken,
  verifySessionToken,
} from "@/lib/auth/jwt";
import type { Role, Session } from "@/lib/auth/jwt";

export type { Role, Session };

type RequireSessionOptions = {
  allowPasswordChangePending?: boolean;
};

type CreateSessionOptions = {
  rememberMe?: boolean;
};

export async function createSession(
  session: Session,
  req: Request,
  options?: CreateSessionOptions
): Promise<void> {
  const rememberMe = options?.rememberMe === true;
  const token = await signSessionToken(session, { rememberMe });
  cookies().set(
    SESSION_COOKIE_NAME,
    token,
    buildSessionCookieOptions(isHttpsRequest(req), rememberMe)
  );
}

export async function clearSession(req: Request): Promise<void> {
  cookies().set(SESSION_COOKIE_NAME, "", buildClearedCookieOptions(isHttpsRequest(req)));
}

async function getSession(): Promise<Session | null> {
  const token = cookies().get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }
  return verifySessionToken(token);
}

export async function requireSession(
  roles: Role[],
  options?: RequireSessionOptions
): Promise<Session> {
  const session = await getSession();
  if (!session) {
    throw new AppError("UNAUTHENTICATED", 401, "Please sign in to continue.");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { isActive: true, mustChangePassword: true },
  });
  if (!user || !user.isActive) {
    throw new AppError(
      "UNAUTHENTICATED",
      401,
      "This account has been deactivated. Ask the owner to reactivate it."
    );
  }

  if (!roles.includes(session.role)) {
    throw new AppError("FORBIDDEN", 403, "Your role does not allow this action.");
  }

  if (!options?.allowPasswordChangePending && user.mustChangePassword) {
    throw new AppError("FORBIDDEN", 403, "Change your temporary password before continuing.");
  }

  return session;
}
