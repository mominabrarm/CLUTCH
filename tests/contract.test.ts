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

let ownerCookie = "";
let learnerCookie = "";

beforeAll(async () => {
  ownerCookie = await loginAs(OWNER_IDENTIFIER, OWNER_PASSWORD);
  learnerCookie = await loginAs(LEARNER_IDENTIFIER, LEARNER_PASSWORD);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("auth and row-scoping contract", () => {
  it("returns 401 without a session cookie", async () => {
    const res = await apiRequest("/api/lessons");
    expect(res.status).toBe(401);
    expect(readErrorBody(res.body).code).toBe("UNAUTHENTICATED");

    const kpiRes = await apiRequest("/api/kpis?range=today");
    expect(kpiRes.status).toBe(401);
    expect(readErrorBody(kpiRes.body).code).toBe("UNAUTHENTICATED");

    const alertRes = await apiRequest("/api/alerts");
    expect(alertRes.status).toBe(401);
    expect(readErrorBody(alertRes.body).code).toBe("UNAUTHENTICATED");
  });

  it("returns 403 for a wrong role", async () => {
    const kpiRes = await apiRequest("/api/kpis?range=today", { cookie: learnerCookie });
    expect(kpiRes.status).toBe(403);
    expect(readErrorBody(kpiRes.body).code).toBe("FORBIDDEN");

    const alertRes = await apiRequest("/api/alerts", { cookie: learnerCookie });
    expect(alertRes.status).toBe(403);
    expect(readErrorBody(alertRes.body).code).toBe("FORBIDDEN");
  });

  it("prevents a learner from reading another learner record", async () => {
    const me = await apiRequest("/api/auth/me", { cookie: learnerCookie });
    const myLearnerId = typeof me.body.learnerId === "string" ? me.body.learnerId : "";
    const otherLearner = await prisma.learner.findFirst({
      where: { id: { not: myLearnerId } },
    });
    expect(otherLearner).not.toBeNull();
    if (!otherLearner) return;

    const res = await apiRequest(`/api/learners/${otherLearner.id}`, { cookie: learnerCookie });
    expect(res.status).toBe(403);
    expect(readErrorBody(res.body).code).toBe("FORBIDDEN");
  });
});

describe("overlap and back-to-back contract", () => {
  it("refuses 07:30-08:00 when 07:00-07:45 exists and allows back-to-back at 07:45", async () => {
    const fx = await createIsolatedFixtures("overlap");
    const extraVehicle = await prisma.vehicle.create({
      data: {
        registration: `MH12OVL${Math.floor(Math.random() * 9000 + 1000)}`,
        type: "CAR",
        isDualControl: true,
        insuranceDueOn: daysFromNowUtc(90),
        serviceDueOn: daysFromNowUtc(90),
        status: "AVAILABLE",
      },
    });
    const extraLearner = await prisma.learner.create({
      data: {
        name: "Overlap Second Learner",
        phone: `93${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`,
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
          startsAt: istDateAt(6, 7, 0).toISOString(),
        },
      });
      expect(first.status).toBe(201);
      const firstId = typeof first.body.id === "string" ? first.body.id : "";

      const overlapping = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          learnerId: extraLearner.id,
          instructorId: fx.instructorId,
          vehicleId: extraVehicle.id,
          startsAt: istDateAt(6, 7, 30).toISOString(),
        },
      });
      expect(overlapping.status).toBe(409);
      const err = readErrorBody(overlapping.body);
      expect(err.code).toBe("LESSON_OVERLAP");
      expect(err.details?.resource).toBe("instructor");
      expect(err.details?.clashingLessonId).toBe(firstId);
      expect(err.details?.startsAt).toBeDefined();
      expect(err.details?.endsAt).toBeDefined();

      const backToBack = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          learnerId: extraLearner.id,
          instructorId: fx.instructorId,
          vehicleId: extraVehicle.id,
          startsAt: istDateAt(6, 7, 45).toISOString(),
        },
      });
      expect(backToBack.status).toBe(201);
    } finally {
      await prisma.lesson.deleteMany({ where: { learnerId: extraLearner.id } });
      await prisma.enrollment.deleteMany({ where: { id: extraEnrollment.id } });
      await prisma.learner.deleteMany({ where: { id: extraLearner.id } });
      await prisma.vehicle.deleteMany({ where: { id: extraVehicle.id } });
      await fx.cleanup();
    }
  });
});

describe("cancellation window contract", () => {
  it("restores credit at 4 h, keeps credit used at 2 h, and refuses double cancel with 409", async () => {
    const fx = await createIsolatedFixtures("cancel");
    try {
      const freeLesson = await prisma.lesson.create({
        data: {
          learnerId: fx.learnerId,
          enrollmentId: fx.enrollmentId,
          instructorId: fx.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: new Date(Date.now() + 4 * 60 * 60 * 1000),
          endsAt: new Date(Date.now() + 4.75 * 60 * 60 * 1000),
          status: "SCHEDULED",
        },
      });
      await prisma.enrollment.update({
        where: { id: fx.enrollmentId },
        data: { lessonsRemaining: 19 },
      });

      const freeCancel = await apiRequest(`/api/lessons/${freeLesson.id}/cancel`, {
        method: "POST",
        cookie: ownerCookie,
      });
      expect(freeCancel.status).toBe(200);
      expect(freeCancel.body.status).toBe("CANCELLED_FREE");

      const afterFree = await prisma.enrollment.findUnique({ where: { id: fx.enrollmentId } });
      expect(afterFree?.lessonsRemaining).toBe(20);

      const doubleCancel = await apiRequest(`/api/lessons/${freeLesson.id}/cancel`, {
        method: "POST",
        cookie: ownerCookie,
      });
      expect(doubleCancel.status).toBe(409);
      expect(readErrorBody(doubleCancel.body).code).toBe("ILLEGAL_TRANSITION");

      const lateLesson = await prisma.lesson.create({
        data: {
          learnerId: fx.learnerId,
          enrollmentId: fx.enrollmentId,
          instructorId: fx.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
          endsAt: new Date(Date.now() + 2.75 * 60 * 60 * 1000),
          status: "SCHEDULED",
        },
      });
      await prisma.enrollment.update({
        where: { id: fx.enrollmentId },
        data: { lessonsRemaining: 19 },
      });

      const lateCancel = await apiRequest(`/api/lessons/${lateLesson.id}/cancel`, {
        method: "POST",
        cookie: ownerCookie,
      });
      expect(lateCancel.status).toBe(200);
      expect(lateCancel.body.status).toBe("CANCELLED_LATE");

      const afterLate = await prisma.enrollment.findUnique({ where: { id: fx.enrollmentId } });
      expect(afterLate?.lessonsRemaining).toBe(19);
    } finally {
      await fx.cleanup();
    }
  });
});

describe("licence clock contract", () => {
  it("enforces missing LLR, 30-day wait, valid day 31, and 6-month expiry", async () => {
    const fx = await createIsolatedFixtures("licence");
    const testDate = daysFromNowUtc(2).toISOString();

    try {
      await prisma.enrollment.update({
        where: { id: fx.enrollmentId },
        data: { status: "COURSE_DONE", lessonsRemaining: 0 },
      });

      await prisma.learner.update({
        where: { id: fx.learnerId },
        data: { llrIssueDate: null },
      });
      const noLlr = await apiRequest(`/api/enrollments/${fx.enrollmentId}/test`, {
        method: "POST",
        cookie: ownerCookie,
        body: { testDate },
      });
      expect(noLlr.status).toBe(422);
      expect(readErrorBody(noLlr.body).code).toBe("NO_LLR_ON_FILE");

      await prisma.learner.update({
        where: { id: fx.learnerId },
        data: { llrIssueDate: daysAgoUtc(20) },
      });
      const tooEarly = await apiRequest(`/api/enrollments/${fx.enrollmentId}/test`, {
        method: "POST",
        cookie: ownerCookie,
        body: { testDate },
      });
      expect(tooEarly.status).toBe(422);
      expect(readErrorBody(tooEarly.body).code).toBe("LICENCE_NOT_ELIGIBLE");

      await prisma.learner.update({
        where: { id: fx.learnerId },
        data: { llrIssueDate: daysAgoUtc(190) },
      });
      const expired = await apiRequest(`/api/enrollments/${fx.enrollmentId}/test`, {
        method: "POST",
        cookie: ownerCookie,
        body: { testDate },
      });
      expect(expired.status).toBe(422);
      expect(readErrorBody(expired.body).code).toBe("LICENCE_EXPIRED");

      await prisma.learner.update({
        where: { id: fx.learnerId },
        data: { llrIssueDate: daysAgoUtc(31) },
      });
      const valid = await apiRequest(`/api/enrollments/${fx.enrollmentId}/test`, {
        method: "POST",
        cookie: ownerCookie,
        body: { testDate },
      });
      expect(valid.status).toBe(201);
      expect(valid.body.status).toBe("TEST_BOOKED");
    } finally {
      await fx.cleanup();
    }
  });
});
