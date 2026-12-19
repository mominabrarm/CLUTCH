import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { apiRequest, createIsolatedFixtures, istDateAt, loginAs, readErrorBody } from "./helpers";

const OWNER_IDENTIFIER = process.env.TEST_OWNER_IDENTIFIER ?? "9820000001";
const OWNER_PASSWORD = process.env.TEST_OWNER_PASSWORD ?? "Clutch@123";
const ROUNDS = 20;

let ownerCookie = "";

beforeAll(async () => {
  ownerCookie = await loginAs(OWNER_IDENTIFIER, OWNER_PASSWORD);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("concurrent overlapping bookings", () => {
  it("allows exactly one 201 and one 409 across 20 simultaneous attempts with zero double-bookings", async () => {
    const fx = await createIsolatedFixtures("concurrency");
    let doubleBookings = 0;

    try {
      for (let round = 0; round < ROUNDS; round += 1) {
        const dayOffset = 10 + round;
        const payload = {
          learnerId: fx.learnerId,
          instructorId: fx.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(dayOffset, 7, 0).toISOString(),
        };

        const [first, second] = await Promise.all([
          apiRequest("/api/lessons", { method: "POST", cookie: ownerCookie, body: payload }),
          apiRequest("/api/lessons", { method: "POST", cookie: ownerCookie, body: payload }),
        ]);

        const statuses = [first.status, second.status].sort((a, b) => a - b);
        expect(statuses).toEqual([201, 409]);

        const conflict = first.status === 409 ? first : second;
        const error = readErrorBody(conflict.body);
        expect(error.code).toBe("LESSON_OVERLAP");
        expect(error.details?.resource).toBeDefined();
        expect(error.details?.clashingLessonId).toBeDefined();
        expect(error.details?.startsAt).toBeDefined();
        expect(error.details?.endsAt).toBeDefined();
      }

      const lessons = await prisma.lesson.findMany({
        where: {
          instructorId: fx.instructorId,
          status: { in: ["SCHEDULED", "COMPLETED", "NO_SHOW"] },
        },
        orderBy: { startsAt: "asc" },
      });

      for (let i = 0; i < lessons.length - 1; i += 1) {
        const current = lessons[i];
        const next = lessons[i + 1];
        if (current && next && current.endsAt.getTime() > next.startsAt.getTime()) {
          doubleBookings += 1;
        }
      }

      process.stdout.write(
        `Concurrency test: ${ROUNDS} overlapping rounds, ${doubleBookings} double-bookings\n`
      );
      expect(lessons).toHaveLength(ROUNDS);
      expect(doubleBookings).toBe(0);
    } finally {
      await fx.cleanup();
    }
  }, 30000);
});
