import { decodeJwt } from "jose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  IDLE_TIMEOUT_SECONDS,
  REMEMBER_ME_TTL_SECONDS,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  inspectSessionToken,
  signSessionToken,
} from "@/lib/auth/jwt";
import { resolveSafeNextPath } from "@/lib/auth/redirect";
import { prisma } from "@/lib/db";
import { apiRequest, loginAs, readErrorBody } from "./helpers";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000";
const OWNER_IDENTIFIER = process.env.TEST_OWNER_IDENTIFIER ?? "9820000001";
const OWNER_PASSWORD = process.env.TEST_OWNER_PASSWORD ?? "Clutch@123";
const STAFF_IDENTIFIER = process.env.TEST_STAFF_IDENTIFIER ?? "9820000002";
const INSTRUCTOR_IDENTIFIER = process.env.TEST_INSTRUCTOR_IDENTIFIER ?? "9820000101";
const LEARNER_IDENTIFIER = process.env.TEST_LEARNER_IDENTIFIER ?? "9820000201";

let ownerUserId = "";

function extractCookieToken(setCookie: string): string {
  const firstPair = setCookie.split(";")[0] ?? "";
  const eqIndex = firstPair.indexOf("=");
  return eqIndex === -1 ? "" : firstPair.slice(eqIndex + 1);
}

beforeAll(async () => {
  const owner = await prisma.user.findFirst({
    where: { phone: OWNER_IDENTIFIER },
    select: { id: true },
  });
  ownerUserId = owner?.id ?? "";
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("session behaviour", () => {
  it("sets no maxAge without remember-me and 7 days with remember-me", async () => {
    const plainRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifier: OWNER_IDENTIFIER,
        password: OWNER_PASSWORD,
        rememberMe: false,
      }),
    });
    expect(plainRes.status).toBe(200);
    const plainCookie = plainRes.headers.get("set-cookie") ?? "";
    expect(plainCookie).toContain(`${SESSION_COOKIE_NAME}=`);
    expect(plainCookie.toLowerCase()).not.toContain("max-age");
    expect(plainCookie.toLowerCase()).not.toContain("expires");

    const plainPayload = decodeJwt(extractCookieToken(plainCookie));
    expect((plainPayload.exp ?? 0) - (plainPayload.iat ?? 0)).toBe(SESSION_TTL_SECONDS);
    expect(typeof plainPayload.lastActive).toBe("number");

    const defaultRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifier: OWNER_IDENTIFIER,
        password: OWNER_PASSWORD,
      }),
    });
    expect(defaultRes.status).toBe(200);
    const defaultCookie = defaultRes.headers.get("set-cookie") ?? "";
    expect(defaultCookie.toLowerCase()).not.toContain("max-age");

    const rememberRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifier: OWNER_IDENTIFIER,
        password: OWNER_PASSWORD,
        rememberMe: true,
      }),
    });
    expect(rememberRes.status).toBe(200);
    const rememberCookie = rememberRes.headers.get("set-cookie") ?? "";
    expect(rememberCookie.toLowerCase()).toContain(`max-age=${REMEMBER_ME_TTL_SECONDS}`);

    const rememberPayload = decodeJwt(extractCookieToken(rememberCookie));
    expect((rememberPayload.exp ?? 0) - (rememberPayload.iat ?? 0)).toBe(REMEMBER_ME_TTL_SECONDS);
  });

  it("rejects an idle session over 2 hours in API and redirects middleware to timeout", async () => {
    expect(ownerUserId.length).toBeGreaterThan(0);
    const nowSeconds = Math.floor(Date.now() / 1000);
    const staleToken = await signSessionToken(
      { userId: ownerUserId, role: "OWNER" },
      {
        nowSeconds,
        lastActive: nowSeconds - (IDLE_TIMEOUT_SECONDS + 60),
        rememberMe: true,
      }
    );

    const inspected = await inspectSessionToken(staleToken, nowSeconds);
    expect(inspected.status).toBe("timeout");

    const apiRes = await apiRequest("/api/auth/me", {
      cookie: `${SESSION_COOKIE_NAME}=${staleToken}`,
    });
    expect(apiRes.status).toBe(401);
    expect(readErrorBody(apiRes.body).code).toBe("UNAUTHENTICATED");

    const pageRes = await fetch(`${BASE_URL}/dashboard`, {
      headers: { cookie: `${SESSION_COOKIE_NAME}=${staleToken}` },
      redirect: "manual",
    });
    expect([302, 307]).toContain(pageRes.status);
    expect(pageRes.headers.get("location")).toContain("/login?reason=timeout");
    const clearedCookie = pageRes.headers.get("set-cookie") ?? "";
    expect(clearedCookie.toLowerCase()).toContain("max-age=0");

    const refreshEligibleToken = await signSessionToken(
      { userId: ownerUserId, role: "OWNER" },
      {
        nowSeconds,
        lastActive: nowSeconds - 360,
        rememberMe: false,
      }
    );
    const activePageRes = await fetch(`${BASE_URL}/dashboard`, {
      headers: { cookie: `${SESSION_COOKIE_NAME}=${refreshEligibleToken}` },
      redirect: "manual",
    });
    expect(activePageRes.status).toBe(200);
    const refreshedCookie = activePageRes.headers.get("set-cookie") ?? "";
    expect(refreshedCookie).toContain(`${SESSION_COOKIE_NAME}=`);
    expect(refreshedCookie.toLowerCase()).not.toContain("max-age");
  });

  it("ignores external next= URLs and keeps / pointing to /login", async () => {
    expect(resolveSafeNextPath("https://evil.example/steal", "/dashboard")).toBe("/dashboard");
    expect(resolveSafeNextPath("http://evil.example/x", "/dashboard")).toBe("/dashboard");
    expect(resolveSafeNextPath("//evil.example/path", "/dashboard")).toBe("/dashboard");
    expect(resolveSafeNextPath("/\\evil.example/path", "/dashboard")).toBe("/dashboard");
    expect(resolveSafeNextPath("javascript:alert(1)", "/dashboard")).toBe("/dashboard");
    expect(resolveSafeNextPath("/login", "/dashboard")).toBe("/dashboard");
    expect(resolveSafeNextPath("/", "/dashboard")).toBe("/dashboard");
    expect(resolveSafeNextPath("/booking?date=2026-12-21", "/dashboard")).toBe(
      "/booking?date=2026-12-21"
    );

    const ownerCookie = await loginAs(OWNER_IDENTIFIER, OWNER_PASSWORD);
    const rootRes = await fetch(`${BASE_URL}/`, {
      headers: { cookie: ownerCookie },
      redirect: "manual",
    });
    expect([302, 307]).toContain(rootRes.status);
    expect(new URL(rootRes.headers.get("location") ?? "", BASE_URL).pathname).toBe("/login");

    const loginWithSessionRes = await fetch(`${BASE_URL}/login`, {
      headers: { cookie: ownerCookie },
      redirect: "manual",
    });
    expect(loginWithSessionRes.status).toBe(200);

    const deepLinkRes = await fetch(`${BASE_URL}/booking?date=2026-12-21`, {
      redirect: "manual",
    });
    expect([302, 307]).toContain(deepLinkRes.status);
    const deepLocation = new URL(deepLinkRes.headers.get("location") ?? "", BASE_URL);
    expect(deepLocation.pathname).toBe("/login");
    expect(deepLocation.searchParams.get("next")).toBe("/booking?date=2026-12-21");
  });

  it("returns 403 for non-owner roles on owner-only routes", async () => {
    const [staffCookie, instructorCookie, learnerCookie] = await Promise.all([
      loginAs(STAFF_IDENTIFIER, OWNER_PASSWORD),
      loginAs(INSTRUCTOR_IDENTIFIER, OWNER_PASSWORD),
      loginAs(LEARNER_IDENTIFIER, OWNER_PASSWORD),
    ]);

    for (const cookie of [staffCookie, instructorCookie, learnerCookie]) {
      const kpisRes = await apiRequest("/api/kpis?range=today", { cookie });
      expect(kpisRes.status).toBe(403);
      expect(readErrorBody(kpisRes.body).code).toBe("FORBIDDEN");

      const usersRes = await apiRequest("/api/users", { cookie });
      expect(usersRes.status).toBe(403);
      expect(readErrorBody(usersRes.body).code).toBe("FORBIDDEN");

      const schoolPatchRes = await apiRequest("/api/school", {
        method: "PATCH",
        cookie,
        body: { closeTime: "19:00" },
      });
      expect(schoolPatchRes.status).toBe(403);
      expect(readErrorBody(schoolPatchRes.body).code).toBe("FORBIDDEN");

      const payRes = await apiRequest("/api/instructors/pay", { cookie });
      expect(payRes.status).toBe(403);
      expect(readErrorBody(payRes.body).code).toBe("FORBIDDEN");

      const reportShareRes = await apiRequest("/api/reports/share-links", {
        method: "POST",
        cookie,
        body: { range: "week" },
      });
      expect(reportShareRes.status).toBe(403);
      expect(readErrorBody(reportShareRes.body).code).toBe("FORBIDDEN");
    }
  });
});
