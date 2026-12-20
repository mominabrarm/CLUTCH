import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "@/lib/auth/password";
import { prisma } from "@/lib/db";
import { apiRequest, createIsolatedFixtures, istDateAt, loginAs, readErrorBody } from "./helpers";

const OWNER_IDENTIFIER = process.env.TEST_OWNER_IDENTIFIER ?? "9820000001";
const OWNER_PASSWORD = process.env.TEST_OWNER_PASSWORD ?? "Clutch@123";
const LEARNER_IDENTIFIER = process.env.TEST_LEARNER_IDENTIFIER ?? "9820000201";
const LEARNER_PASSWORD = process.env.TEST_LEARNER_PASSWORD ?? "Clutch@123";
const TEST_PASSWORD = "RollbackTest@123";

let ownerCookie = "";
let learnerCookie = "";

beforeAll(async () => {
  ownerCookie = await loginAs(OWNER_IDENTIFIER, OWNER_PASSWORD);
  learnerCookie = await loginAs(LEARNER_IDENTIFIER, LEARNER_PASSWORD);
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function createInstructorWithCookie(prefix: string) {
  const phone = `97${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
  const passwordHash = await hashPassword(TEST_PASSWORD);
  const user = await prisma.user.create({
    data: {
      name: `Rollback Instructor ${prefix}`,
      phone,
      email: `rb-${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}@test.local`,
      passwordHash,
      role: "INSTRUCTOR",
      mustChangePassword: false,
    },
  });
  const instructor = await prisma.instructor.create({
    data: {
      userId: user.id,
      name: user.name,
      gender: "FEMALE",
      workStart: "06:00",
      workEnd: "20:00",
      status: "ACTIVE",
    },
  });
  const cookie = await loginAs(phone, TEST_PASSWORD);
  return {
    userId: user.id,
    instructorId: instructor.id,
    cookie,
    cleanup: async () => {
      await prisma.instructor.deleteMany({ where: { id: instructor.id } });
      await prisma.user.deleteMany({ where: { id: user.id } });
    },
  };
}

describe("lesson rollback contract", () => {
  it("enforces authentication and role/ownership checks", async () => {
    const fx = await createIsolatedFixtures("rb-auth");
    const ownInst = await createInstructorWithCookie("own");
    const otherInst = await createInstructorWithCookie("other");
    const staffPhone = `98${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
    const staffUser = await prisma.user.create({
      data: {
        name: "Rollback Staff",
        phone: staffPhone,
        email: `rb-staff-${Date.now()}@test.local`,
        passwordHash: await hashPassword(TEST_PASSWORD),
        role: "STAFF",
        mustChangePassword: false,
      },
    });
    const staffCookie = await loginAs(staffPhone, TEST_PASSWORD);

    try {
      const lesson = await prisma.lesson.create({
        data: {
          learnerId: fx.learnerId,
          enrollmentId: fx.enrollmentId,
          instructorId: ownInst.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(12, 7, 0),
          endsAt: istDateAt(12, 7, 45),
          status: "COMPLETED",
        },
      });

      const unauth = await apiRequest(`/api/lessons/${lesson.id}/rollback`, { method: "POST" });
      expect(unauth.status).toBe(401);
      expect(readErrorBody(unauth.body).code).toBe("UNAUTHENTICATED");

      const asLearner = await apiRequest(`/api/lessons/${lesson.id}/rollback`, {
        method: "POST",
        cookie: learnerCookie,
      });
      expect(asLearner.status).toBe(403);
      expect(readErrorBody(asLearner.body).code).toBe("FORBIDDEN");

      const asStaff = await apiRequest(`/api/lessons/${lesson.id}/rollback`, {
        method: "POST",
        cookie: staffCookie,
      });
      expect(asStaff.status).toBe(403);
      expect(readErrorBody(asStaff.body).code).toBe("FORBIDDEN");

      const asOtherInstructor = await apiRequest(`/api/lessons/${lesson.id}/rollback`, {
        method: "POST",
        cookie: otherInst.cookie,
      });
      expect(asOtherInstructor.status).toBe(403);
      expect(readErrorBody(asOtherInstructor.body).code).toBe("FORBIDDEN");

      const asOwner = await apiRequest(`/api/lessons/${lesson.id}/rollback`, {
        method: "POST",
        cookie: ownerCookie,
      });
      expect(asOwner.status).toBe(200);
      expect(asOwner.body.status).toBe("SCHEDULED");
    } finally {
      await prisma.lesson.deleteMany({
        where: { instructorId: { in: [ownInst.instructorId, otherInst.instructorId] } },
      });
      await ownInst.cleanup();
      await otherInst.cleanup();
      await prisma.user.deleteMany({ where: { id: staffUser.id } });
      await fx.cleanup();
    }
  });

  it("rolls back COMPLETED and NO_SHOW to SCHEDULED, preserves credits and progress notes, and rejects invalid transitions", async () => {
    const fx = await createIsolatedFixtures("rb-state");
    const inst = await createInstructorWithCookie("state");

    try {
      await prisma.enrollment.update({
        where: { id: fx.enrollmentId },
        data: { lessonsRemaining: 18 },
      });

      const lesson = await prisma.lesson.create({
        data: {
          learnerId: fx.learnerId,
          enrollmentId: fx.enrollmentId,
          instructorId: inst.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(12, 8, 0),
          endsAt: istDateAt(12, 8, 45),
          status: "SCHEDULED",
        },
      });

      const note = await prisma.progressNote.create({
        data: {
          lessonId: lesson.id,
          skills: ["Clutch", "Brake"],
          rating: 4,
          comment: "Steady control",
        },
      });

      const scheduledRollback = await apiRequest(`/api/lessons/${lesson.id}/rollback`, {
        method: "POST",
        cookie: inst.cookie,
      });
      expect(scheduledRollback.status).toBe(409);
      expect(readErrorBody(scheduledRollback.body).code).toBe("ILLEGAL_TRANSITION");

      const completed = await apiRequest(`/api/lessons/${lesson.id}/complete`, {
        method: "POST",
        cookie: inst.cookie,
      });
      expect(completed.status).toBe(200);
      expect(completed.body.status).toBe("COMPLETED");

      const rolledBackFromComplete = await apiRequest(`/api/lessons/${lesson.id}/rollback`, {
        method: "POST",
        cookie: inst.cookie,
      });
      expect(rolledBackFromComplete.status).toBe(200);
      expect(rolledBackFromComplete.body.status).toBe("SCHEDULED");

      const doubleRollback = await apiRequest(`/api/lessons/${lesson.id}/rollback`, {
        method: "POST",
        cookie: inst.cookie,
      });
      expect(doubleRollback.status).toBe(409);
      expect(readErrorBody(doubleRollback.body).code).toBe("ILLEGAL_TRANSITION");

      const noShow = await apiRequest(`/api/lessons/${lesson.id}/no-show`, {
        method: "POST",
        cookie: inst.cookie,
      });
      expect(noShow.status).toBe(200);
      expect(noShow.body.status).toBe("NO_SHOW");

      const rolledBackFromNoShow = await apiRequest(`/api/lessons/${lesson.id}/rollback`, {
        method: "POST",
        cookie: inst.cookie,
      });
      expect(rolledBackFromNoShow.status).toBe(200);
      expect(rolledBackFromNoShow.body.status).toBe("SCHEDULED");

      const afterEnrollment = await prisma.enrollment.findUnique({ where: { id: fx.enrollmentId } });
      expect(afterEnrollment?.lessonsRemaining).toBe(18);

      const preservedNote = await prisma.progressNote.findUnique({ where: { id: note.id } });
      expect(preservedNote).not.toBeNull();
      expect(preservedNote?.comment).toBe("Steady control");

      const cancelledLesson = await prisma.lesson.create({
        data: {
          learnerId: fx.learnerId,
          enrollmentId: fx.enrollmentId,
          instructorId: inst.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(12, 9, 0),
          endsAt: istDateAt(12, 9, 45),
          status: "CANCELLED_FREE",
        },
      });
      const cancelledRollback = await apiRequest(`/api/lessons/${cancelledLesson.id}/rollback`, {
        method: "POST",
        cookie: inst.cookie,
      });
      expect(cancelledRollback.status).toBe(409);
      expect(readErrorBody(cancelledRollback.body).code).toBe("ILLEGAL_TRANSITION");

      const lateCancelledLesson = await prisma.lesson.create({
        data: {
          learnerId: fx.learnerId,
          enrollmentId: fx.enrollmentId,
          instructorId: inst.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(12, 10, 0),
          endsAt: istDateAt(12, 10, 45),
          status: "CANCELLED_LATE",
        },
      });
      const lateCancelledRollback = await apiRequest(
        `/api/lessons/${lateCancelledLesson.id}/rollback`,
        {
          method: "POST",
          cookie: inst.cookie,
        }
      );
      expect(lateCancelledRollback.status).toBe(409);
      expect(readErrorBody(lateCancelledRollback.body).code).toBe("ILLEGAL_TRANSITION");
    } finally {
      await prisma.progressNote.deleteMany({ where: { lesson: { learnerId: fx.learnerId } } });
      await prisma.lesson.deleteMany({ where: { instructorId: inst.instructorId } });
      await inst.cleanup();
      await fx.cleanup();
    }
  });

  it("reopens a COURSE_DONE enrollment back to ACTIVE when its last course lesson is rolled back", async () => {
    const fx = await createIsolatedFixtures("rb-course-done");
    const inst = await createInstructorWithCookie("done");

    try {
      await prisma.enrollment.update({
        where: { id: fx.enrollmentId },
        data: { lessonsRemaining: 0, status: "ACTIVE" },
      });

      const lastLesson = await prisma.lesson.create({
        data: {
          learnerId: fx.learnerId,
          enrollmentId: fx.enrollmentId,
          instructorId: inst.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(12, 11, 0),
          endsAt: istDateAt(12, 11, 45),
          status: "SCHEDULED",
        },
      });

      const completeRes = await apiRequest(`/api/lessons/${lastLesson.id}/complete`, {
        method: "POST",
        cookie: inst.cookie,
      });
      expect(completeRes.status).toBe(200);

      const doneEnrollment = await prisma.enrollment.findUnique({ where: { id: fx.enrollmentId } });
      expect(doneEnrollment?.status).toBe("COURSE_DONE");

      const rollbackRes = await apiRequest(`/api/lessons/${lastLesson.id}/rollback`, {
        method: "POST",
        cookie: inst.cookie,
      });
      expect(rollbackRes.status).toBe(200);
      expect(rollbackRes.body.status).toBe("SCHEDULED");

      const reopenedEnrollment = await prisma.enrollment.findUnique({
        where: { id: fx.enrollmentId },
      });
      expect(reopenedEnrollment?.status).toBe("ACTIVE");

      const recompleteRes = await apiRequest(`/api/lessons/${lastLesson.id}/complete`, {
        method: "POST",
        cookie: inst.cookie,
      });
      expect(recompleteRes.status).toBe(200);

      const doneAgain = await prisma.enrollment.findUnique({ where: { id: fx.enrollmentId } });
      expect(doneAgain?.status).toBe("COURSE_DONE");
    } finally {
      await prisma.lesson.deleteMany({ where: { instructorId: inst.instructorId } });
      await inst.cleanup();
      await fx.cleanup();
    }
  });
});
