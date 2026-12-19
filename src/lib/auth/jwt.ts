import { SignJWT, jwtVerify } from "jose";

export type Role = "OWNER" | "STAFF" | "INSTRUCTOR" | "LEARNER";

export type Session = {
  userId: string;
  role: Role;
  learnerId?: string;
  instructorId?: string;
};

export const SESSION_COOKIE_NAME = "clutch_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12;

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

export async function signSessionToken(session: Session): Promise<string> {
  const claims: Record<string, string> = {
    userId: session.userId,
    role: session.role,
  };
  if (session.learnerId) {
    claims.learnerId = session.learnerId;
  }
  if (session.instructorId) {
    claims.instructorId = session.instructorId;
  }

  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(jwtSecret);
}

export async function verifySessionToken(token: string): Promise<Session | null> {
  try {
    const { payload } = await jwtVerify(token, jwtSecret, {
      algorithms: ["HS256"],
    });
    if (typeof payload.userId !== "string" || !isRole(payload.role)) {
      return null;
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
    return session;
  } catch {
    return null;
  }
}
