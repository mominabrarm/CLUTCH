import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  IDLE_REFRESH_INTERVAL_SECONDS,
  SESSION_COOKIE_NAME,
  buildClearedCookieOptions,
  buildSessionCookieOptions,
  inspectSessionToken,
  isHttpsRequest,
  signSessionToken,
} from "@/lib/auth/jwt";

function redirectTo(req: NextRequest, pathname: string): NextResponse {
  return NextResponse.redirect(new URL(pathname, req.url));
}

export async function middleware(req: NextRequest): Promise<NextResponse> {
  const { pathname, search } = req.nextUrl;

  if (pathname === "/setup" || pathname.startsWith("/share/")) {
    return NextResponse.next();
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const inspected = token ? await inspectSessionToken(token) : null;
  const secure = isHttpsRequest(req);

  if (inspected?.status === "timeout") {
    if (pathname === "/login" && req.nextUrl.searchParams.get("reason") === "timeout") {
      const response = NextResponse.next();
      response.cookies.set(SESSION_COOKIE_NAME, "", buildClearedCookieOptions(secure));
      return response;
    }
    const response = redirectTo(req, "/login?reason=timeout");
    response.cookies.set(SESSION_COOKIE_NAME, "", buildClearedCookieOptions(secure));
    return response;
  }

  if (pathname === "/") {
    const response = redirectTo(req, "/login");
    if (token && (!inspected || inspected.status === "invalid")) {
      response.cookies.set(SESSION_COOKIE_NAME, "", buildClearedCookieOptions(secure));
    }
    return response;
  }

  if (pathname === "/login") {
    const response = NextResponse.next();
    if (token && (!inspected || inspected.status === "invalid")) {
      response.cookies.set(SESSION_COOKIE_NAME, "", buildClearedCookieOptions(secure));
    }
    return response;
  }

  if (!inspected || inspected.status !== "valid") {
    const nextTarget = `${pathname}${search}`;
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("next", nextTarget);
    const response = NextResponse.redirect(loginUrl);
    if (token) {
      response.cookies.set(SESSION_COOKIE_NAME, "", buildClearedCookieOptions(secure));
    }
    return response;
  }

  const response = NextResponse.next();
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (nowSeconds - inspected.lastActive >= IDLE_REFRESH_INTERVAL_SECONDS) {
    const refreshedToken = await signSessionToken(inspected.session, {
      rememberMe: inspected.rememberMe,
      lastActive: nowSeconds,
      nowSeconds,
    });
    response.cookies.set(
      SESSION_COOKIE_NAME,
      refreshedToken,
      buildSessionCookieOptions(secure, inspected.rememberMe)
    );
  }
  return response;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
