import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { calculateInstructorPay } from "@/lib/instructor-pay";
import {
  PRACTICE_QUESTIONS,
  computeReadyForLlTest,
  gradePracticeAttempt,
} from "@/lib/practice-questions";
import {
  apiRequest,
  createIsolatedFixtures,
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

function istDateOnlyString(date: Date): string {
  const ist = new Date(date.getTime() + 5.5 * 60 * 60 * 1000);
  return `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, "0")}-${String(
    ist.getUTCDate()
  ).padStart(2, "0")}`;
}

describe("school ops features", () => {
  it("excludes instructors on leave from availability and flags bookings during leave", async () => {
    const fx = await createIsolatedFixtures("leave");
    const targetStart = istDateAt(9, 8, 0);
    const targetDateStr = istDateOnlyString(targetStart);

    try {
      const beforeLeave = await apiRequest(
        `/api/availability?learnerId=${fx.learnerId}&startsAt=${encodeURIComponent(
          targetStart.toISOString()
        )}`,
        { cookie: ownerCookie }
      );
      expect(beforeLeave.status).toBe(200);
      const beforeInstructors = (beforeLeave.body.instructors as Array<{ id: string }>) ?? [];
      expect(beforeInstructors.some((item) => item.id === fx.instructorId)).toBe(true);

      const leaveRes = await apiRequest(`/api/instructors/${fx.instructorId}/leave`, {
        method: "POST",
        cookie: ownerCookie,
        body: {
          fromDate: targetDateStr,
          toDate: targetDateStr,
          reason: "Medical appointment",
        },
      });
      expect(leaveRes.status).toBe(201);

      const afterLeave = await apiRequest(
        `/api/availability?learnerId=${fx.learnerId}&startsAt=${encodeURIComponent(
          targetStart.toISOString()
        )}`,
        { cookie: ownerCookie }
      );
      expect(afterLeave.status).toBe(200);
      const afterInstructors = (afterLeave.body.instructors as Array<{ id: string }>) ?? [];
      expect(afterInstructors.some((item) => item.id === fx.instructorId)).toBe(false);

      const refusedBooking = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          learnerId: fx.learnerId,
          instructorId: fx.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: targetStart.toISOString(),
        },
      });
      expect(refusedBooking.status).toBe(422);
      expect(readErrorBody(refusedBooking.body).message?.toLowerCase()).toContain("leave");
    } finally {
      await fx.cleanup();
    }
  });

  it("enforces constraints during breakdown rescue moves", async () => {
    const fx = await createIsolatedFixtures("rescue");
    const busyVehicle = await prisma.vehicle.create({
      data: {
        registration: `MH12RSQ${Math.floor(Math.random() * 9000 + 1000)}`,
        type: "CAR",
        isDualControl: true,
        insuranceDueOn: daysFromNowUtc(90),
        serviceDueOn: daysFromNowUtc(90),
        status: "AVAILABLE",
      },
    });
    const otherLearner = await prisma.learner.create({
      data: {
        name: "Rescue Busy Learner",
        phone: `95${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`,
        status: "ACTIVE",
        vehicleType: "CAR",
        llrIssueDate: daysFromNowUtc(-45),
      },
    });
    const otherEnrollment = await prisma.enrollment.create({
      data: {
        learnerId: otherLearner.id,
        courseId: fx.courseId,
        lessonsRemaining: 5,
        status: "ACTIVE",
      },
    });
    const otherUser = await prisma.user.create({
      data: {
        name: "Rescue Busy Instructor",
        phone: `96${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`,
        passwordHash: "$2a$10$abcdefghijklmnopqrstuv",
        role: "INSTRUCTOR",
        mustChangePassword: false,
      },
    });
    const otherInstructor = await prisma.instructor.create({
      data: {
        userId: otherUser.id,
        name: otherUser.name,
        gender: "FEMALE",
        workStart: "06:00",
        workEnd: "13:00",
        status: "ACTIVE",
      },
    });

    try {
      const slotStart = istDateAt(10, 9, 0);
      const targetLesson = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          learnerId: fx.learnerId,
          instructorId: fx.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: slotStart.toISOString(),
        },
      });
      expect(targetLesson.status).toBe(201);
      const lessonId = String(targetLesson.body.id);

      const busyLesson = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          learnerId: otherLearner.id,
          instructorId: otherInstructor.id,
          vehicleId: busyVehicle.id,
          startsAt: slotStart.toISOString(),
        },
      });
      expect(busyLesson.status).toBe(201);

      const breakdownRes = await apiRequest(`/api/vehicles/${fx.vehicleId}/breakdown`, {
        method: "POST",
        cookie: ownerCookie,
      });
      expect(breakdownRes.status).toBe(200);

      const clashMove = await apiRequest(`/api/vehicles/${fx.vehicleId}/rescue`, {
        method: "POST",
        cookie: ownerCookie,
        body: {
          lessonId,
          targetVehicleId: busyVehicle.id,
        },
      });
      expect(clashMove.status).toBe(409);
      expect(readErrorBody(clashMove.body).code).toBe("LESSON_OVERLAP");

      const moveIntoBroken = await apiRequest(`/api/vehicles/${fx.vehicleId}/rescue`, {
        method: "POST",
        cookie: ownerCookie,
        body: {
          lessonId,
          targetVehicleId: fx.vehicleId,
        },
      });
      expect(moveIntoBroken.status).toBe(422);
    } finally {
      await prisma.lesson.deleteMany({
        where: { OR: [{ learnerId: otherLearner.id }, { vehicleId: busyVehicle.id }] },
      });
      await prisma.enrollment.deleteMany({ where: { id: otherEnrollment.id } });
      await prisma.learner.deleteMany({ where: { id: otherLearner.id } });
      await prisma.vehicle.deleteMany({ where: { id: busyVehicle.id } });
      await prisma.instructor.deleteMany({ where: { id: otherInstructor.id } });
      await prisma.user.deleteMany({ where: { id: otherUser.id } });
      await fx.cleanup();
    }
  });

  it("enforces the 9/15 practice-test pass mark and 12/15 readiness rule", async () => {
    expect(PRACTICE_QUESTIONS.length).toBe(30);
    const sample15 = PRACTICE_QUESTIONS.slice(0, 15);

    const buildAnswers = (correctCount: number) =>
      sample15.map((question, idx) => ({
        questionId: question.id,
        selectedIndex:
          idx < correctCount ? question.answerIndex : ((question.answerIndex + 1) % 4),
      }));

    const fail8 = gradePracticeAttempt(buildAnswers(8));
    expect(fail8.score).toBe(8);
    expect(fail8.total).toBe(15);
    expect(fail8.passed).toBe(false);

    const pass9 = gradePracticeAttempt(buildAnswers(9));
    expect(pass9.score).toBe(9);
    expect(pass9.passed).toBe(true);

    expect(computeReadyForLlTest([{ score: 12 }, { score: 12 }])).toBe(true);
    expect(computeReadyForLlTest([{ score: 15 }, { score: 11 }])).toBe(false);
    expect(computeReadyForLlTest([{ score: 14 }])).toBe(false);

    const apiFail = await apiRequest("/api/practice-test/attempts", {
      method: "POST",
      cookie: learnerCookie,
      body: { answers: buildAnswers(8) },
    });
    expect(apiFail.status).toBe(201);
    const createdAttempt = apiFail.body.attempt as { id: string; score: number; passed: boolean };
    expect(createdAttempt.score).toBe(8);
    expect(createdAttempt.passed).toBe(false);

    await prisma.practiceAttempt.delete({ where: { id: createdAttempt.id } });
  });

  it("calculates instructor pay with no-shows included and cancellations excluded", async () => {
    const start = new Date("2026-12-10T02:30:00.000Z");
    const end45 = new Date(start.getTime() + 45 * 60 * 1000);
    const end60 = new Date(start.getTime() + 60 * 60 * 1000);

    const calc = calculateInstructorPay(
      [
        { startsAt: start, endsAt: end45, status: "COMPLETED" },
        { startsAt: start, endsAt: end45, status: "NO_SHOW" },
        { startsAt: start, endsAt: end60, status: "CANCELLED_FREE" },
        { startsAt: start, endsAt: end60, status: "CANCELLED_LATE" },
        { startsAt: start, endsAt: end60, status: "SCHEDULED" },
      ],
      "400.00"
    );

    expect(calc.completedCount).toBe(1);
    expect(calc.noShowCount).toBe(1);
    expect(calc.taughtCount).toBe(2);
    expect(calc.hours).toBe(1.5);
    expect(calc.pay).toBe("600.00");

    const ownerPayRes = await apiRequest("/api/instructors/pay", { cookie: ownerCookie });
    expect(ownerPayRes.status).toBe(200);
    expect(ownerPayRes.body.thisMonth).toBeDefined();
    expect(ownerPayRes.body.lastMonth).toBeDefined();

    const learnerPayRes = await apiRequest("/api/instructors/pay", { cookie: learnerCookie });
    expect(learnerPayRes.status).toBe(403);
  });

  it("shares read-only owner reports without private learner names", async () => {
    const createRes = await apiRequest("/api/reports/share-links", {
      method: "POST",
      cookie: ownerCookie,
      body: { range: "month" },
    });
    expect(createRes.status).toBe(201);
    const token = String(createRes.body.token);

    try {
      const publicRes = await apiRequest(`/api/reports/share/${encodeURIComponent(token)}`);
      expect(publicRes.status).toBe(200);
      const summary = publicRes.body.summary as Record<string, unknown>;
      expect(summary.topDebtors).toBeUndefined();
      expect(Array.isArray(summary.incomeByCourse)).toBe(true);
      expect(Array.isArray(summary.costPerVehicle)).toBe(true);
      expect(publicRes.body.range).toBe("month");
    } finally {
      await prisma.reportShareLink.deleteMany({ where: { token } });
    }
  });
});
