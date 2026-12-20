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
      const suggestions = err.details?.suggestions;
      expect(Array.isArray(suggestions)).toBe(true);
      const suggestionList = suggestions as unknown[];
      expect(suggestionList.length).toBeGreaterThanOrEqual(1);
      expect(suggestionList.length).toBeLessThanOrEqual(3);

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
      const unpaidInvoice = await prisma.invoice.create({
        data: {
          number: `INV-TST-${Date.now()}`,
          enrollmentId: fx.enrollmentId,
          status: "ISSUED",
          issuedAt: new Date(),
          taxableSubtotal: "1000.00",
          gstTotal: "180.00",
          govtFeeTotal: "0.00",
          grandTotal: "1180.00",
        },
      });
      const dueBlocked = await apiRequest(`/api/enrollments/${fx.enrollmentId}/test`, {
        method: "POST",
        cookie: ownerCookie,
        body: { testDate },
      });
      expect(dueBlocked.status).toBe(422);
      expect(readErrorBody(dueBlocked.body).code).toBe("BALANCE_DUE");

      await prisma.invoice.update({
        where: { id: unpaidInvoice.id },
        data: { status: "PAID" },
      });
      await prisma.payment.create({
        data: {
          invoiceId: unpaidInvoice.id,
          amount: "1180.00",
          method: "UPI",
          paidAt: new Date(),
        },
      });

      const valid = await apiRequest(`/api/enrollments/${fx.enrollmentId}/test`, {
        method: "POST",
        cookie: ownerCookie,
        body: { testDate, vehicleId: fx.vehicleId },
      });
      expect(valid.status).toBe(201);
      const enrollmentBody =
        typeof valid.body.enrollment === "object" && valid.body.enrollment !== null
          ? (valid.body.enrollment as Record<string, unknown>)
          : valid.body;
      expect(enrollmentBody.status).toBe("TEST_BOOKED");
    } finally {
      await fx.cleanup();
    }
  });
});

describe("billing GST and payment contract", () => {
  it("computes 18% GST on taxable lines, keeps GOVT_FEE untaxed, and refuses over-payments", async () => {
    const fx = await createIsolatedFixtures("billing");
    try {
      const draft = await apiRequest("/api/invoices", {
        method: "POST",
        cookie: ownerCookie,
        body: { enrollmentId: fx.enrollmentId, govtFeeAmount: "500.00" },
      });
      expect(draft.status).toBe(201);
      expect(draft.body.status).toBe("DRAFT");
      expect(draft.body.taxableSubtotal).toBe("6500.00");
      expect(draft.body.gstTotal).toBe("1170.00");
      expect(draft.body.govtFeeTotal).toBe("500.00");
      expect(draft.body.grandTotal).toBe("8170.00");

      const invoiceId = typeof draft.body.id === "string" ? draft.body.id : "";
      const issued = await apiRequest(`/api/invoices/${invoiceId}/issue`, {
        method: "POST",
        cookie: ownerCookie,
      });
      expect(issued.status).toBe(200);
      expect(issued.body.status).toBe("ISSUED");

      const doubleIssue = await apiRequest(`/api/invoices/${invoiceId}/issue`, {
        method: "POST",
        cookie: ownerCookie,
      });
      expect(doubleIssue.status).toBe(409);
      expect(readErrorBody(doubleIssue.body).code).toBe("ILLEGAL_TRANSITION");

      const overPay = await apiRequest(`/api/invoices/${invoiceId}/payments`, {
        method: "POST",
        cookie: ownerCookie,
        body: { amount: "9000.00", method: "UPI" },
      });
      expect(overPay.status).toBe(400);
      expect(readErrorBody(overPay.body).code).toBe("VALIDATION_FAILED");

      const partPay = await apiRequest(`/api/invoices/${invoiceId}/payments`, {
        method: "POST",
        cookie: ownerCookie,
        body: { amount: "3170.00", method: "CASH" },
      });
      expect(partPay.status).toBe(200);
      expect(partPay.body.status).toBe("PART_PAID");
      expect(partPay.body.balance).toBe("5000.00");

      const finalPay = await apiRequest(`/api/invoices/${invoiceId}/payments`, {
        method: "POST",
        cookie: ownerCookie,
        body: { amount: "5000.00", method: "CARD" },
      });
      expect(finalPay.status).toBe(200);
      expect(finalPay.body.status).toBe("PAID");
      expect(finalPay.body.balance).toBe("0.00");
    } finally {
      await fx.cleanup();
    }
  });
});

describe("share link privacy contract", () => {
  it("serves progress publicly and omits private learner fields", async () => {
    const fx = await createIsolatedFixtures("share");
    try {
      const created = await apiRequest(`/api/learners/${fx.learnerId}/share-links`, {
        method: "POST",
        cookie: ownerCookie,
      });
      expect(created.status).toBe(201);
      const token = typeof created.body.token === "string" ? created.body.token : "";
      expect(token.length).toBeGreaterThan(0);

      const shared = await apiRequest(`/api/share/${token}`);
      expect(shared.status).toBe(200);
      expect(shared.body.learnerName).toBeDefined();
      expect(shared.body.notes).toBeDefined();
      expect(shared.body.phone).toBeUndefined();
      expect(shared.body.address).toBeUndefined();
      expect(shared.body.pickupAddress).toBeUndefined();
      expect(shared.body.llrIssueDate).toBeUndefined();
      expect(shared.body.idProofPath).toBeUndefined();
      expect(shared.body.addressProofPath).toBeUndefined();
      expect(shared.body.photoPath).toBeUndefined();
      expect(shared.body.dues).toBeUndefined();
    } finally {
      await fx.cleanup();
    }
  });
});

describe("vehicle state transition contract", () => {
  it("enforces breakdown -> in_service -> available and blocks breakdown -> available", async () => {
    const fx = await createIsolatedFixtures("vehicle");
    try {
      const breakdown = await apiRequest(`/api/vehicles/${fx.vehicleId}/breakdown`, {
        method: "POST",
        cookie: ownerCookie,
      });
      expect(breakdown.status).toBe(200);
      expect(breakdown.body.status).toBe("BREAKDOWN");
      expect(breakdown.body.hasOpenAlert).toBe(true);
      expect(breakdown.body.breakdownCount).toBe(1);
      expect(Array.isArray(breakdown.body.affectedLessons)).toBe(true);

      const illegal = await apiRequest(`/api/vehicles/${fx.vehicleId}/status`, {
        method: "PATCH",
        cookie: ownerCookie,
        body: { status: "AVAILABLE" },
      });
      expect(illegal.status).toBe(409);
      expect(readErrorBody(illegal.body).code).toBe("ILLEGAL_TRANSITION");

      const inService = await apiRequest(`/api/vehicles/${fx.vehicleId}/status`, {
        method: "PATCH",
        cookie: ownerCookie,
        body: { status: "IN_SERVICE" },
      });
      expect(inService.status).toBe(200);
      expect(inService.body.status).toBe("IN_SERVICE");

      const available = await apiRequest(`/api/vehicles/${fx.vehicleId}/status`, {
        method: "PATCH",
        cookie: ownerCookie,
        body: { status: "AVAILABLE" },
      });
      expect(available.status).toBe(200);
      expect(available.body.status).toBe("AVAILABLE");
      expect(available.body.hasOpenAlert).toBe(false);
    } finally {
      await fx.cleanup();
    }
  });

  it("refuses creating a second vehicle with an existing nickname", async () => {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const nickname = `Test Car ${suffix}`;
    const reg1 = `MH12NK${Math.floor(Math.random() * 9000 + 1000)}`;
    const reg2 = `MH12NK${Math.floor(Math.random() * 9000 + 1000)}B`;
    const createdIds: string[] = [];

    try {
      const first = await apiRequest("/api/vehicles", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          registration: reg1,
          nickname,
          makeModel: "Maruti Swift Dzire",
          type: "CAR",
          isDualControl: true,
          insuranceDueOn: daysFromNowUtc(90).toISOString(),
          serviceDueOn: daysFromNowUtc(90).toISOString(),
        },
      });
      expect(first.status).toBe(201);
      expect(first.body.vehicleName).toBe(nickname);
      expect(first.body.makeModel).toBe("Maruti Swift Dzire");
      if (typeof first.body.id === "string") createdIds.push(first.body.id);

      const second = await apiRequest("/api/vehicles", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          registration: reg2,
          nickname,
          makeModel: "Hyundai i20",
          type: "CAR",
          isDualControl: true,
          insuranceDueOn: daysFromNowUtc(90).toISOString(),
          serviceDueOn: daysFromNowUtc(90).toISOString(),
        },
      });
      expect(second.status).toBe(400);
      const err = readErrorBody(second.body);
      expect(err.code).toBe("VALIDATION_FAILED");
      expect(err.message).toBe(`Another vehicle is already called ${nickname}.`);
    } finally {
      if (createdIds.length > 0) {
        await prisma.vehicle.deleteMany({ where: { id: { in: createdIds } } });
      }
    }
  });
});

function istMinutesOfDay(isoString: string): number {
  const istMs = new Date(isoString).getTime() + 5.5 * 60 * 60 * 1000;
  const ist = new Date(istMs);
  return ist.getUTCHours() * 60 + ist.getUTCMinutes();
}

function hhmmToMinutes(hhmm: string): number {
  const [hours, minutes] = hhmm.split(":").map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

describe("school closing time contract", () => {
  it("refuses narrowing closing time past existing instructors, and drops post-close slots once adjusted", async () => {
    const profileRes = await apiRequest("/api/school", { cookie: ownerCookie });
    expect(profileRes.status).toBe(200);
    const originalCloseTime =
      typeof profileRes.body.closeTime === "string" ? profileRes.body.closeTime : "20:00";

    const futureDay = new Date(Date.now() + 9 * 24 * 60 * 60 * 1000 + 5.5 * 60 * 60 * 1000);
    const dateStr = `${futureDay.getUTCFullYear()}-${String(futureDay.getUTCMonth() + 1).padStart(2, "0")}-${String(futureDay.getUTCDate()).padStart(2, "0")}`;

    const loweredCloseTime = "18:00";
    const lateInstructors = await prisma.instructor.findMany({
      where: { workEnd: { gt: loweredCloseTime } },
      select: { id: true, workEnd: true },
    });

    try {
      const initialSlotsRes = await apiRequest(
        `/api/slots?learnerId=learner-aarav&date=${dateStr}`,
        { cookie: ownerCookie }
      );
      expect(initialSlotsRes.status).toBe(200);
      const initialSlots = initialSlotsRes.body.items as Array<{ endsAt: string }>;
      expect(initialSlots.length).toBeGreaterThan(0);

      const originalCloseMins = hhmmToMinutes(originalCloseTime);
      for (const slot of initialSlots) {
        expect(istMinutesOfDay(slot.endsAt)).toBeLessThanOrEqual(originalCloseMins);
      }

      if (lateInstructors.length > 0) {
        const refused = await apiRequest("/api/school", {
          method: "PATCH",
          cookie: ownerCookie,
          body: { closeTime: loweredCloseTime },
        });
        expect(refused.status).toBe(422);
        expect(readErrorBody(refused.body).code).toBe("VALIDATION_FAILED");
        expect(readErrorBody(refused.body).message).toContain("Amit Jadhav");

        await prisma.instructor.updateMany({
          where: { id: { in: lateInstructors.map((inst) => inst.id) } },
          data: { workEnd: loweredCloseTime },
        });
      }

      const patchRes = await apiRequest("/api/school", {
        method: "PATCH",
        cookie: ownerCookie,
        body: { closeTime: loweredCloseTime },
      });
      expect(patchRes.status).toBe(200);
      expect(patchRes.body.closeTime).toBe(loweredCloseTime);

      const loweredSlotsRes = await apiRequest(
        `/api/slots?learnerId=learner-aarav&date=${dateStr}`,
        { cookie: ownerCookie }
      );
      expect(loweredSlotsRes.status).toBe(200);
      const loweredSlots = loweredSlotsRes.body.items as Array<{ endsAt: string }>;
      const loweredCloseMins = hhmmToMinutes(loweredCloseTime);

      expect(loweredSlots.length).toBeLessThan(initialSlots.length);
      for (const slot of loweredSlots) {
        expect(istMinutesOfDay(slot.endsAt)).toBeLessThanOrEqual(loweredCloseMins);
      }
    } finally {
      await apiRequest("/api/school", {
        method: "PATCH",
        cookie: ownerCookie,
        body: { closeTime: originalCloseTime },
      });
      for (const inst of lateInstructors) {
        await prisma.instructor.update({
          where: { id: inst.id },
          data: { workEnd: inst.workEnd },
        });
      }
    }
  });
});

describe("forced password change contract", () => {
  it("blocks a new staff user until they change their temporary password", async () => {
    const phone = `95${String(Date.now()).slice(-8)}`;
    const tempPassword = "TempPassword@123";
    const newPassword = "NewPassword@456";
    let createdUserId = "";

    try {
      const created = await apiRequest("/api/users", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          name: "Temp Staff User",
          phone,
          role: "STAFF",
          password: tempPassword,
        },
      });
      expect(created.status).toBe(201);
      createdUserId = typeof created.body.id === "string" ? created.body.id : "";

      const firstLogin = await apiRequest("/api/auth/login", {
        method: "POST",
        body: { identifier: phone, password: tempPassword },
      });
      expect(firstLogin.status).toBe(200);
      expect((firstLogin.body.user as Record<string, unknown>).mustChangePassword).toBe(true);

      const tempCookie = await loginAs(phone, tempPassword);
      const blocked = await apiRequest("/api/learners", { cookie: tempCookie });
      expect(blocked.status).toBe(403);
      expect(readErrorBody(blocked.body).code).toBe("FORBIDDEN");

      const changed = await apiRequest("/api/auth/change-password", {
        method: "POST",
        cookie: tempCookie,
        body: { currentPassword: tempPassword, newPassword },
      });
      expect(changed.status).toBe(204);

      const allowed = await apiRequest("/api/learners", { cookie: tempCookie });
      expect(allowed.status).toBe(200);

      const secondLogin = await apiRequest("/api/auth/login", {
        method: "POST",
        body: { identifier: phone, password: newPassword },
      });
      expect(secondLogin.status).toBe(200);
      expect((secondLogin.body.user as Record<string, unknown>).mustChangePassword).toBe(false);
    } finally {
      if (createdUserId) {
        await prisma.user.deleteMany({ where: { id: createdUserId } });
      }
    }
  });
});

describe("first-run setup contract", () => {
  it("returns 201 on first setup and 409 on a second setup attempt", async () => {
    const existingOwners = await prisma.user.findMany({
      where: { role: "OWNER" },
      select: { id: true },
    });
    const originalProfile = await prisma.schoolProfile.findFirst({
      orderBy: { createdAt: "asc" },
    });
    const phone = `96${String(Date.now()).slice(-8)}`;
    let createdOwnerId = "";

    try {
      if (existingOwners.length > 0) {
        await prisma.user.updateMany({
          where: { id: { in: existingOwners.map((owner) => owner.id) } },
          data: { role: "STAFF" },
        });
      }

      const payload = {
        schoolName: "Setup Test Driving School",
        schoolAddress: "Kochi",
        schoolPhone: "9820099999",
        name: "Setup Owner",
        phone,
        email: `setup-${Date.now()}@test.local`,
        password: "SetupPassword@123",
      };

      const first = await apiRequest("/api/setup", { method: "POST", body: payload });
      expect(first.status).toBe(201);
      const userObj = first.body.user as Record<string, unknown>;
      createdOwnerId = typeof userObj.id === "string" ? userObj.id : "";

      const second = await apiRequest("/api/setup", { method: "POST", body: payload });
      expect(second.status).toBe(409);
      expect(readErrorBody(second.body).code).toBe("ILLEGAL_TRANSITION");
    } finally {
      if (createdOwnerId) {
        await prisma.user.deleteMany({ where: { id: createdOwnerId } });
      }
      if (existingOwners.length > 0) {
        await prisma.user.updateMany({
          where: { id: { in: existingOwners.map((owner) => owner.id) } },
          data: { role: "OWNER" },
        });
      }
      if (originalProfile) {
        await prisma.schoolProfile.update({
          where: { id: originalProfile.id },
          data: {
            name: originalProfile.name,
            address: originalProfile.address,
            phone: originalProfile.phone,
            email: originalProfile.email,
            gstin: originalProfile.gstin,
            openTime: originalProfile.openTime,
            closeTime: originalProfile.closeTime,
            slotStepMinutes: originalProfile.slotStepMinutes,
          },
        });
      }
    }
  });
});

describe("school identity and users contract", () => {
  it("exposes only name, address, and phone on the public school endpoint", async () => {
    const res = await apiRequest("/api/school/public");
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(["address", "name", "phone"]);
    expect(res.body.name).toBe("FirstGear Driving School");
    expect(res.body.address).toBe("Pune, Maharashtra");
    expect(typeof res.body.phone).toBe("string");
  });

  it("restricts GET /api/users to owners and omits sensitive fields", async () => {
    const unauth = await apiRequest("/api/users");
    expect(unauth.status).toBe(401);
    expect(readErrorBody(unauth.body).code).toBe("UNAUTHENTICATED");

    const forbidden = await apiRequest("/api/users", { cookie: learnerCookie });
    expect(forbidden.status).toBe(403);
    expect(readErrorBody(forbidden.body).code).toBe("FORBIDDEN");

    const okRes = await apiRequest("/api/users", { cookie: ownerCookie });
    expect(okRes.status).toBe(200);
    const items = okRes.body.items as Array<Record<string, unknown>>;
    expect(Array.isArray(items)).toBe(true);
    expect(items.length).toBeGreaterThan(0);
    expect(items.some((user) => user.role === "OWNER")).toBe(true);
    expect(items[0]).not.toHaveProperty("passwordHash");
  });

  it("includes schoolPhone alongside school details on invoices", async () => {
    const res = await apiRequest("/api/invoices", { cookie: ownerCookie });
    expect(res.status).toBe(200);
    const items = res.body.items as Array<Record<string, unknown>>;
    expect(items.length).toBeGreaterThan(0);
    expect(typeof items[0]?.schoolName).toBe("string");
    expect(typeof items[0]?.schoolAddress).toBe("string");
    expect(typeof items[0]?.schoolPhone).toBe("string");
    expect("schoolGstin" in (items[0] ?? {})).toBe(true);
  });
});

describe("custom instructor work hours contract", () => {
  it("refuses out-of-hours bookings and allows bookings inside custom hours", async () => {
    const fx = await createIsolatedFixtures("cust-book");
    try {
      const patchRes = await apiRequest(`/api/instructors/${fx.instructorId}`, {
        method: "PATCH",
        cookie: ownerCookie,
        body: { workStart: "10:00", workEnd: "14:00" },
      });
      expect(patchRes.status).toBe(200);
      expect(patchRes.body.workStart).toBe("10:00");
      expect(patchRes.body.workEnd).toBe("14:00");

      const tooEarly = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          learnerId: fx.learnerId,
          instructorId: fx.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(11, 9, 0).toISOString(),
          durationMinutes: 45,
        },
      });
      expect(tooEarly.status).toBe(422);
      expect(readErrorBody(tooEarly.body).code).toBe("VALIDATION_FAILED");
      expect(readErrorBody(tooEarly.body).message).toContain("starts work at 10:00 AM");

      const tooLate = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          learnerId: fx.learnerId,
          instructorId: fx.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(11, 13, 30).toISOString(),
          durationMinutes: 45,
        },
      });
      expect(tooLate.status).toBe(422);
      expect(readErrorBody(tooLate.body).code).toBe("VALIDATION_FAILED");
      expect(readErrorBody(tooLate.body).message).toContain("finishes work at 2:00 PM");

      const inside = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          learnerId: fx.learnerId,
          instructorId: fx.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(11, 10, 0).toISOString(),
          durationMinutes: 45,
        },
      });
      expect(inside.status).toBe(201);
    } finally {
      await fx.cleanup();
    }
  });

  it("refuses instructor work hours outside school hours, under 1 hour, or off step", async () => {
    const fx = await createIsolatedFixtures("cust-val");
    try {
      const beforeOpen = await apiRequest("/api/users", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          name: "Early Instructor",
          phone: `97${String(Date.now()).slice(-8)}`,
          role: "INSTRUCTOR",
          password: "TempPassword@123",
          gender: "FEMALE",
          workStart: "05:00",
          workEnd: "12:00",
        },
      });
      expect(beforeOpen.status).toBe(400);
      expect(readErrorBody(beforeOpen.body).code).toBe("VALIDATION_FAILED");
      expect(readErrorBody(beforeOpen.body).message).toBe(
        "Work hours must be between 06:00 and 20:00."
      );

      const afterClose = await apiRequest(`/api/instructors/${fx.instructorId}`, {
        method: "PATCH",
        cookie: ownerCookie,
        body: { workStart: "14:00", workEnd: "21:00" },
      });
      expect(afterClose.status).toBe(400);
      expect(readErrorBody(afterClose.body).message).toBe(
        "Work hours must be between 06:00 and 20:00."
      );

      const tooShort = await apiRequest(`/api/instructors/${fx.instructorId}`, {
        method: "PATCH",
        cookie: ownerCookie,
        body: { workStart: "10:00", workEnd: "10:30" },
      });
      expect(tooShort.status).toBe(400);
      expect(readErrorBody(tooShort.body).message).toBe("Work hours must be at least 1 hour.");

      const badStep = await apiRequest(`/api/instructors/${fx.instructorId}`, {
        method: "PATCH",
        cookie: ownerCookie,
        body: { workStart: "10:05", workEnd: "12:00" },
      });
      expect(badStep.status).toBe(400);
      expect(readErrorBody(badStep.body).message).toContain("step");
    } finally {
      await fx.cleanup();
    }
  });

  it("keeps existing future lessons and reports outsideHoursCount when hours are shortened", async () => {
    const fx = await createIsolatedFixtures("cust-keep");
    try {
      const initPatch = await apiRequest(`/api/instructors/${fx.instructorId}`, {
        method: "PATCH",
        cookie: ownerCookie,
        body: { workStart: "08:00", workEnd: "15:00" },
      });
      expect(initPatch.status).toBe(200);

      const booked = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          learnerId: fx.learnerId,
          instructorId: fx.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(12, 12, 0).toISOString(),
          durationMinutes: 45,
        },
      });
      expect(booked.status).toBe(201);
      const lessonId = String(booked.body.id);

      const shrunk = await apiRequest(`/api/instructors/${fx.instructorId}`, {
        method: "PATCH",
        cookie: ownerCookie,
        body: { workStart: "08:00", workEnd: "11:00" },
      });
      expect(shrunk.status).toBe(200);
      expect(shrunk.body.outsideHoursCount).toBe(1);

      const stillExists = await prisma.lesson.findUnique({ where: { id: lessonId } });
      expect(stillExists?.status).toBe("SCHEDULED");
    } finally {
      await fx.cleanup();
    }
  });

  it("validates GSTIN format and supports 60-minute booking start step in school settings", async () => {
    const initial = await apiRequest("/api/school", { cookie: ownerCookie });
    expect(initial.status).toBe(200);
    const originalStep = initial.body.slotStepMinutes;
    const originalGstin = initial.body.gstin ?? null;

    try {
      const badGstin = await apiRequest("/api/school", {
        method: "PATCH",
        cookie: ownerCookie,
        body: { gstin: "INVALID-GSTIN" },
      });
      expect(badGstin.status).toBe(400);
      expect(readErrorBody(badGstin.body).code).toBe("VALIDATION_FAILED");

      const updated = await apiRequest("/api/school", {
        method: "PATCH",
        cookie: ownerCookie,
        body: { slotStepMinutes: 60, gstin: "27ABCDE1234F1Z5" },
      });
      expect(updated.status).toBe(200);
      expect(updated.body.slotStepMinutes).toBe(60);
      expect(updated.body.gstin).toBe("27ABCDE1234F1Z5");
    } finally {
      await apiRequest("/api/school", {
        method: "PATCH",
        cookie: ownerCookie,
        body: { slotStepMinutes: originalStep, gstin: originalGstin },
      });
    }
  });
});
