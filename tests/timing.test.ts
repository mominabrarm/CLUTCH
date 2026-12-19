import { beforeAll, describe, expect, it } from "vitest";
import { apiRequest, istDateAt, loginAs } from "./helpers";

const OWNER_IDENTIFIER = process.env.TEST_OWNER_IDENTIFIER ?? "9820000001";
const OWNER_PASSWORD = process.env.TEST_OWNER_PASSWORD ?? "Clutch@123";

let ownerCookie = "";

beforeAll(async () => {
  ownerCookie = await loginAs(OWNER_IDENTIFIER, OWNER_PASSWORD);
});

describe("lessons query timing", () => {
  it("queries one week of lessons on seeded data and reports elapsed milliseconds", async () => {
    const from = istDateAt(-21, 0, 0).toISOString();
    const to = istDateAt(-14, 0, 0).toISOString();
    const url = `/api/lessons?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;

    const warmup = await apiRequest(url, { cookie: ownerCookie });
    expect(warmup.status).toBe(200);

    const startedAt = performance.now();
    const response = await apiRequest(url, { cookie: ownerCookie });
    const elapsedMs = Math.round((performance.now() - startedAt) * 100) / 100;

    process.stdout.write(`Timing test: GET /api/lessons (1 week) took ${elapsedMs} ms\n`);

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.items)).toBe(true);
    expect((response.body.items as unknown[]).length).toBeGreaterThan(0);
    expect(elapsedMs).toBeLessThan(5000);
  });
});
