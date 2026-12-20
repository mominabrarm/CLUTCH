import { SignJWT, jwtVerify } from "jose";

export type Role = "OWNER" | "STAFF" | "INSTRUCTOR" | "LEARNER";

export type Session = {
  userId: string;
  role: Role;
  learnerId?: string;
  instructorId?: string;
};

export type SignSessionOptions = {
  rememberMe?: boolean;
  lastActive?: number;
  nowSeconds?: number;
};

export type TokenInspectResult =
  | {
      status: "valid";
      session: Session;
      lastActive: number;
      rememberMe: boolean;
    }
  | { status: "timeout" }
  | { status: "invalid" };

export const SESSION_COOKIE_NAME = "clutch_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12;
export const REMEMBER_ME_TTL_SECONDS = 60 * 60 * 24 * 7;
export const IDLE_TIMEOUT_SECONDS = 60 * 60 * 2;
export const IDLE_REFRESH_INTERVAL_SECONDS = 60 * 5;

const ROLES: readonly Role[] = ["OWNER", "STAFF", "INSTRUCTOR", "LEARNER"];

const rawJwtSecret = process.env.JWT_SECRET;
if (!rawJwtSecret) {
  throw new Error("JWT_SECRET environment variable is required");
}
const jwtSecret = new TextEncoder().encode(rawJwtSecret);

function isRole(value: unknown): value is Role {
  return typeof value === "string" && ROLES.some((role) => role === value);
}

export function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (forwardedProto) {
    return forwardedProto === "https";
  }
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function buildSessionCookieOptions(secure: boolean, rememberMe: boolean) {
  const base = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
  };
  return rememberMe ? { ...base, maxAge: REMEMBER_ME_TTL_SECONDS } : base;
}

export function buildClearedCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: 0,
  };
}

export async function signSessionToken(
  session: Session,
  options?: SignSessionOptions
): Promise<string> {
  const now = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const rememberMe = options?.rememberMe === true;
  const ttlSeconds = rememberMe ? REMEMBER_ME_TTL_SECONDS : SESSION_TTL_SECONDS;
  const lastActive = options?.lastActive ?? now;

  const claims: Record<string, string | number | boolean> = {
    userId: session.userId,
    role: session.role,
    lastActive,
    rememberMe,
  };
  if (session.learnerId) {
    claims.learnerId = session.learnerId;
  }
  if (session.instructorId) {
    claims.instructorId = session.instructorId;
  }

  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(now)
    .setExpirationTime(now + ttlSeconds)
    .sign(jwtSecret);
}

export async function inspectSessionToken(
  token: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): Promise<TokenInspectResult> {
  try {
    const { payload } = await jwtVerify(token, jwtSecret, {
      algorithms: ["HS256"],
    });
    if (
      typeof payload.userId !== "string" ||
      !isRole(payload.role) ||
      typeof payload.lastActive !== "number" ||
      !Number.isFinite(payload.lastActive)
    ) {
      return { status: "invalid" };
    }

    if (nowSeconds - payload.lastActive > IDLE_TIMEOUT_SECONDS) {
      return { status: "timeout" };
    }

    const session: Session = {
      userId: payload.userId,
      role: payload.role,
    };
    if (typeof payload.learnerId === "string") {
      session.learnerId = payload.learnerId;
    }
    if (typeof payload.instructorId === "string") {
      session.instructorId = payload.instructorId;
    }

    return {
      status: "valid",
      session,
      lastActive: payload.lastActive,
      rememberMe: payload.rememberMe === true,
    };
  } catch {
    return { status: "invalid" };
  }
}

export async function verifySessionToken(token: string): Promise<Session | null> {
  const result = await inspectSessionToken(token);
  return result.status === "valid" ? result.session : null;
}
