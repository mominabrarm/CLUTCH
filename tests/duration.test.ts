import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import {
  apiRequest,
  createIsolatedFixtures,
  daysAgoUtc,
  daysFromNowUtc,
  istDateAt,
  loginAs,
  readErrorBody,
} from "./helpers";

const OWNER_IDENTIFIER = process.env.TEST_OWNER_IDENTIFIER ?? "9820000001";
const OWNER_PASSWORD = process.env.TEST_OWNER_PASSWORD ?? "Clutch@123";
const LEARNER_IDENTIFIER = process.env.TEST_LEARNER_IDENTIFIER ?? "9820000201";
const LEARNER_PASSWORD = process.env.TEST_LEARNER_PASSWORD ?? "Clutch@123";

const MINUTE_MS = 60 * 1000;

let ownerCookie = "";
let learnerCookie = "";

beforeAll(async () => {
  ownerCookie = await loginAs(OWNER_IDENTIFIER, OWNER_PASSWORD);
  learnerCookie = await loginAs(LEARNER_IDENTIFIER, LEARNER_PASSWORD);
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function createEveningInstructor(label: string) {
  const suffix = `${label}-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  const user = await prisma.user.create({
    data: {
      name: `Evening ${suffix}`,
      phone: `94${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`,
      email: `${suffix}@test.local`,
      passwordHash: "$2a$10$abcdefghijklmnopqrstuv",
      role: "INSTRUCTOR",
      mustChangePassword: false,
    },
  });
  const instructor = await prisma.instructor.create({
    data: {
      userId: user.id,
      name: user.name,
      gender: "MALE",
      workStart: "13:00",
      workEnd: "20:00",
      status: "ACTIVE",
    },
  });
  return { userId: user.id, instructorId: instructor.id };
}

describe("flexible lesson duration", () => {
  it("books a 20-minute lesson (201) and uses one credit", async () => {
    const fx = await createIsolatedFixtures("dur-20");
    try {
      const startsAt = istDateAt(8, 7, 10);
      const res = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          learnerId: fx.learnerId,
          instructorId: fx.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: startsAt.toISOString(),
          durationMinutes: 20,
        },
      });
      expect(res.status).toBe(201);
      const endMs = new Date(String(res.body.endsAt)).getTime();
      const startMs = new Date(String(res.body.startsAt)).getTime();
      expect((endMs - startMs) / MINUTE_MS).toBe(20);

      const enrollment = await prisma.enrollment.findUnique({ where: { id: fx.enrollmentId } });
      expect(enrollment?.lessonsRemaining).toBe(19);
    } finally {
      await fx.cleanup();
    }
  });

  it("refuses 15 minutes, 125 minutes, non-5-minute steps, and non-5-minute start times", async () => {
    const fx = await createIsolatedFixtures("dur-invalid");
    try {
      const baseBody = {
        learnerId: fx.learnerId,
        instructorId: fx.instructorId,
        vehicleId: fx.vehicleId,
        startsAt: istDateAt(8, 8, 0).toISOString(),
      };

      const tooShort = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: { ...baseBody, durationMinutes: 15 },
      });
      expect(tooShort.status).toBe(400);
      expect(readErrorBody(tooShort.body).code).toBe("VALIDATION_FAILED");
      expect(readErrorBody(tooShort.body).message).toBe("A lesson must be at least 20 minutes.");

      const tooLong = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: { ...baseBody, durationMinutes: 125 },
      });
      expect(tooLong.status).toBe(400);
      expect(readErrorBody(tooLong.body).code).toBe("VALIDATION_FAILED");
      expect(readErrorBody(tooLong.body).message).toBe("A lesson can be at most 120 minutes.");

      const badStep = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: { ...baseBody, durationMinutes: 23 },
      });
      expect(badStep.status).toBe(400);
      expect(readErrorBody(badStep.body).code).toBe("VALIDATION_FAILED");
      expect(readErrorBody(badStep.body).message).toBe(
        "Lesson duration must be in 5-minute steps."
      );

      const badStart = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: { ...baseBody, startsAt: istDateAt(8, 8, 2).toISOString(), durationMinutes: 30 },
      });
      expect(badStart.status).toBe(400);
      expect(readErrorBody(badStart.body).code).toBe("VALIDATION_FAILED");
    } finally {
      await fx.cleanup();
    }
  });

  it("refuses lessons ending after closing time or past instructor work hours", async () => {
    const fx = await createIsolatedFixtures("dur-hours");
    const evening = await createEveningInstructor("dur-eve");
    try {
      const afterClose = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          learnerId: fx.learnerId,
          instructorId: evening.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(8, 19, 30).toISOString(),
          durationMinutes: 45,
        },
      });
      expect(afterClose.status).toBe(422);
      expect(readErrorBody(afterClose.body).code).toBe("VALIDATION_FAILED");
      expect(readErrorBody(afterClose.body).message).toBe(
        "This lesson would end after closing time (8:00 PM)."
      );

      const pastWork = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          learnerId: fx.learnerId,
          instructorId: fx.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(8, 12, 45).toISOString(),
          durationMinutes: 30,
        },
      });
      expect(pastWork.status).toBe(422);
      expect(readErrorBody(pastWork.body).code).toBe("VALIDATION_FAILED");
      expect(readErrorBody(pastWork.body).message).toMatch(/finishes work at 1:00 PM\.$/);
    } finally {
      await prisma.lesson.deleteMany({ where: { instructorId: evening.instructorId } });
      await prisma.instructor.deleteMany({ where: { id: evening.instructorId } });
      await prisma.user.deleteMany({ where: { id: evening.userId } });
      await fx.cleanup();
    }
  });

  it("rejects a raw SQL insert shorter than 20 minutes via lessons_min_duration CHECK", async () => {
    const fx = await createIsolatedFixtures("dur-sql");
    try {
      const startsAt = istDateAt(8, 9, 0);
      const endsAt = new Date(startsAt.getTime() + 15 * MINUTE_MS);
      let caught = "";
      try {
        await prisma.$executeRaw`
          INSERT INTO lessons (
            id, learner_id, enrollment_id, instructor_id, vehicle_id,
            starts_at, ends_at, status, is_trial, is_extra, charge_amount,
            created_at, updated_at
          ) VALUES (
            ${`lesson-short-sql-${Date.now()}`}, ${fx.learnerId}, ${fx.enrollmentId},
            ${fx.instructorId}, ${fx.vehicleId}, ${startsAt}, ${endsAt},
            'SCHEDULED'::"LessonStatus", false, false, 0, NOW(), NOW()
          )
        `;
      } catch (err) {
        caught = String(err);
      }
      expect(caught).toContain("lessons_min_duration");
    } finally {
      await fx.cleanup();
    }
  });

  it("refuses overlapping custom-length lessons and allows back-to-back bookings", async () => {
    const fx = await createIsolatedFixtures("dur-overlap");
    const extraVehicle = await prisma.vehicle.create({
      data: {
        registration: `MH12DUR${Math.floor(Math.random() * 9000 + 1000)}`,
        type: "CAR",
        isDualControl: true,
        insuranceDueOn: daysFromNowUtc(90),
        serviceDueOn: daysFromNowUtc(90),
        status: "AVAILABLE",
      },
    });
    const extraLearner = await prisma.learner.create({
      data: {
        name: "Duration Second Learner",
        phone: `95${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`,
        status: "ACTIVE",
        vehicleType: "CAR",
        llrIssueDate: daysAgoUtc(45),
      },
    });
    const extraEnrollment = await prisma.enrollment.create({
      data: {
        learnerId: extraLearner.id,
        courseId: fx.courseId,
        lessonsRemaining: 20,
        status: "ACTIVE",
      },
    });

    try {
      const first = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          learnerId: fx.learnerId,
          instructorId: fx.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(9, 7, 0).toISOString(),
          durationMinutes: 60,
        },
      });
      expect(first.status).toBe(201);
      const firstId = String(first.body.id);

      const clash = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          learnerId: extraLearner.id,
          instructorId: fx.instructorId,
          vehicleId: extraVehicle.id,
          startsAt: istDateAt(9, 7, 45).toISOString(),
          durationMinutes: 20,
        },
      });
      expect(clash.status).toBe(409);
      const err = readErrorBody(clash.body);
      expect(err.code).toBe("LESSON_OVERLAP");
      expect(err.details?.clashingLessonId).toBe(firstId);
      const suggestions = Array.isArray(err.details?.suggestions)
        ? (err.details.suggestions as Array<{ startsAt: string; instructorId: string }>)
        : [];
      expect(
        suggestions.some(
          (item) =>
            item.instructorId === fx.instructorId &&
            item.startsAt === istDateAt(9, 8, 0).toISOString()
        )
      ).toBe(true);

      const backToBack = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          learnerId: extraLearner.id,
          instructorId: fx.instructorId,
          vehicleId: extraVehicle.id,
          startsAt: istDateAt(9, 8, 0).toISOString(),
          durationMinutes: 20,
        },
      });
      expect(backToBack.status).toBe(201);
      const diffMinutes =
        (new Date(String(backToBack.body.endsAt)).getTime() -
          new Date(String(backToBack.body.startsAt)).getTime()) /
        MINUTE_MS;
      expect(diffMinutes).toBe(20);
    } finally {
      await prisma.lesson.deleteMany({ where: { learnerId: extraLearner.id } });
      await prisma.enrollment.deleteMany({ where: { id: extraEnrollment.id } });
      await prisma.learner.deleteMany({ where: { id: extraLearner.id } });
      await prisma.vehicle.deleteMany({ where: { id: extraVehicle.id } });
      await fx.cleanup();
    }
  });

  it("allows PATCH /api/lessons/[id] to update durationMinutes and validates bounds", async () => {
    const fx = await createIsolatedFixtures("dur-patch");
    try {
      const created = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          learnerId: fx.learnerId,
          instructorId: fx.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(9, 10, 0).toISOString(),
          durationMinutes: 45,
        },
      });
      expect(created.status).toBe(201);
      const lessonId = String(created.body.id);

      const tooShort = await apiRequest(`/api/lessons/${lessonId}`, {
        method: "PATCH",
        cookie: ownerCookie,
        body: { durationMinutes: 15 },
      });
      expect(tooShort.status).toBe(400);
      expect(readErrorBody(tooShort.body).message).toBe("A lesson must be at least 20 minutes.");

      const resized = await apiRequest(`/api/lessons/${lessonId}`, {
        method: "PATCH",
        cookie: ownerCookie,
        body: { durationMinutes: 30 },
      });
      expect(resized.status).toBe(200);
      const diffMinutes =
        (new Date(String(resized.body.endsAt)).getTime() -
          new Date(String(resized.body.startsAt)).getTime()) /
        MINUTE_MS;
      expect(diffMinutes).toBe(30);
    } finally {
      await fx.cleanup();
    }
  });

  it("serves GET /api/availability with auth, row-scoping, filters, reason, and suggestions", async () => {
    const fx = await createIsolatedFixtures("dur-avail");
    try {
      const startsAt = istDateAt(10, 7, 10).toISOString();
      const unauth = await apiRequest(
        `/api/availability?learnerId=${fx.learnerId}&startsAt=${encodeURIComponent(startsAt)}&durationMinutes=25`
      );
      expect(unauth.status).toBe(401);

      const forbidden = await apiRequest(
        `/api/availability?learnerId=${fx.learnerId}&startsAt=${encodeURIComponent(startsAt)}&durationMinutes=25`,
        { cookie: learnerCookie }
      );
      expect(forbidden.status).toBe(403);

      const openRes = await apiRequest(
        `/api/availability?learnerId=${fx.learnerId}&startsAt=${encodeURIComponent(startsAt)}&durationMinutes=25`,
        { cookie: ownerCookie }
      );
      expect(openRes.status).toBe(200);
      const instructors = openRes.body.instructors as Array<{ id: string }>;
      const vehicles = openRes.body.vehicles as Array<{ id: string }>;
      expect(instructors.some((item) => item.id === fx.instructorId)).toBe(true);
      expect(vehicles.some((item) => item.id === fx.vehicleId)).toBe(true);
      expect(openRes.body.reason).toBeUndefined();

      const lateStartsAt = istDateAt(10, 19, 45).toISOString();
      const lateRes = await apiRequest(
        `/api/availability?learnerId=${fx.learnerId}&startsAt=${encodeURIComponent(lateStartsAt)}&durationMinutes=30`,
        { cookie: ownerCookie }
      );
      expect(lateRes.status).toBe(200);
      expect(lateRes.body.instructors).toEqual([]);
      expect(lateRes.body.vehicles).toEqual([]);
      expect(lateRes.body.reason).toBe("This lesson would end after closing time (8:00 PM).");
      expect(Array.isArray(lateRes.body.suggestions)).toBe(true);
      expect((lateRes.body.suggestions as unknown[]).length).toBeGreaterThan(0);

      await prisma.instructor.update({
        where: { id: fx.instructorId },
        data: { status: "ON_LEAVE" },
      });
      await prisma.vehicle.update({
        where: { id: fx.vehicleId },
        data: { status: "IN_SERVICE" },
      });
      const filteredRes = await apiRequest(
        `/api/availability?learnerId=${fx.learnerId}&startsAt=${encodeURIComponent(startsAt)}&durationMinutes=25`,
        { cookie: ownerCookie }
      );
      expect(filteredRes.status).toBe(200);
      expect(
        (filteredRes.body.instructors as Array<{ id: string }>).some(
          (item) => item.id === fx.instructorId
        )
      ).toBe(false);
      expect(
        (filteredRes.body.vehicles as Array<{ id: string }>).some(
          (item) => item.id === fx.vehicleId
        )
      ).toBe(false);
    } finally {
      await fx.cleanup();
    }
  });
});
