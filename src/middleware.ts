import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, isHttpsRequest, verifySessionToken } from "@/lib/auth/jwt";
import type { Role } from "@/lib/auth/jwt";

const ROLE_LANDING_PATH: Record<Role, string> = {
  OWNER: "/dashboard",
  STAFF: "/learners",
  INSTRUCTOR: "/today",
  LEARNER: "/my-lessons",
};

function redirectTo(req: NextRequest, pathname: string): NextResponse {
  return NextResponse.redirect(new URL(pathname, req.url));
}

export async function middleware(req: NextRequest): Promise<NextResponse> {
  const { pathname } = req.nextUrl;

  if (pathname === "/setup" || pathname.startsWith("/share/")) {
    return NextResponse.next();
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  if (pathname === "/login" || pathname === "/signup") {
    if (session) {
      return redirectTo(req, ROLE_LANDING_PATH[session.role]);
    }
    return NextResponse.next();
  }

  if (!session) {
    const response = redirectTo(req, "/login");
    if (token) {
      response.cookies.set(SESSION_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: isHttpsRequest(req),
        path: "/",
        maxAge: 0,
      });
    }
    return response;
  }

  if (pathname === "/") {
    return redirectTo(req, ROLE_LANDING_PATH[session.role]);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
