import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { apiRequest, istDateAt, loginAs, readErrorBody } from "./helpers";

describe("learner self sign-up contract", () => {
  it("cannot create a STAFF or OWNER account via POST /api/signup", async () => {
    const carCourse = await prisma.course.findFirst({
      where: { vehicleType: "CAR" },
      select: { id: true },
    });
    expect(carCourse).not.toBeNull();
    if (!carCourse) return;

    const basePayload = {
      name: "Role Escalation Test",
      phone: "9876500011",
      email: "role-test@example.com",
      dateOfBirth: "2002-05-10",
      vehicleType: "CAR",
      preferredCourseId: carCourse.id,
      pickupAddress: "FC Road, Shivajinagar, Pune",
      password: "Password123",
    };

    const staffAttempt = await apiRequest("/api/signup", {
      method: "POST",
      body: { ...basePayload, role: "STAFF" },
    });
    expect(staffAttempt.status).toBe(400);
    expect(readErrorBody(staffAttempt.body).code).toBe("VALIDATION_FAILED");

    const ownerAttempt = await apiRequest("/api/signup", {
      method: "POST",
      body: { ...basePayload, role: "OWNER" },
    });
    expect(ownerAttempt.status).toBe(400);
    expect(readErrorBody(ownerAttempt.body).code).toBe("VALIDATION_FAILED");

    const leaked = await prisma.user.findUnique({ where: { phone: basePayload.phone } });
    expect(leaked).toBeNull();
  });

  it("enforces age and duplicate checks, creates a PROSPECT learner + WEBSITE enquiry, allows trial booking only, and supports staff conversion", async () => {
    const carCourse = await prisma.course.findFirst({
      where: { vehicleType: "CAR" },
      select: { id: true },
    });
    expect(carCourse).not.toBeNull();
    if (!carCourse) return;

    const catalogRes = await apiRequest("/api/signup");
    expect(catalogRes.status).toBe(200);
    expect(Array.isArray(catalogRes.body.items)).toBe(true);

    const phone = `97${String(Date.now()).slice(-8)}`;
    const email = `signup-${Date.now()}@example.com`;
    let createdUserId = "";
    let createdLearnerId = "";

    try {
      const minorRes = await apiRequest("/api/signup", {
        method: "POST",
        body: {
          name: "Minor Applicant",
          phone,
          email,
          dateOfBirth: "2010-05-10",
          vehicleType: "CAR",
          preferredCourseId: carCourse.id,
          pickupAddress: "Karve Road, Kothrud, Pune",
          password: "Password123",
        },
      });
      expect(minorRes.status).toBe(400);
      expect(readErrorBody(minorRes.body).message).toContain("18");

      const signupResponse = await fetch(
        `${process.env.TEST_BASE_URL ?? "http://localhost:3000"}/api/signup`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: "Riya Kulkarni",
            phone,
            email,
            dateOfBirth: "2002-05-10",
            vehicleType: "CAR",
            preferredCourseId: carCourse.id,
            pickupAddress: "Karve Road, Kothrud, Pune",
            password: "Password123",
          }),
        }
      );
      expect(signupResponse.status).toBe(201);
      const setCookie = signupResponse.headers.get("set-cookie");
      expect(setCookie).toBeTruthy();
      const learnerCookie = (setCookie ?? "").split(";")[0];
      const payload = (await signupResponse.json()) as Record<string, unknown>;
      const userObj = payload.user as Record<string, unknown>;
      expect(userObj.role).toBe("LEARNER");
      expect(payload.message).toBe(
        "Welcome to FirstGear! The front desk will call you to confirm your course."
      );
      createdUserId = String(userObj.id);
      createdLearnerId = String(payload.learnerId);

      const ownerCookie = await loginAs(
        process.env.TEST_OWNER_IDENTIFIER ?? "9820000001",
        process.env.TEST_OWNER_PASSWORD ?? "Clutch@123"
      );
      const enquiriesRes = await apiRequest("/api/enquiries?status=NEW", { cookie: ownerCookie });
      expect(enquiriesRes.status).toBe(200);
      const enquiries = enquiriesRes.body.items as Array<Record<string, unknown>>;
      const mine = enquiries.find((item) => item.learnerId === createdLearnerId);
      expect(mine).toBeDefined();
      expect(mine?.source).toBe("WEBSITE");
      expect(mine?.status).toBe("NEW");

      const freeInstructor = await prisma.instructor.findFirst({
        where: { status: "ACTIVE", workStart: "06:00" },
        select: { id: true },
      });
      const freeCar = await prisma.vehicle.findFirst({
        where: { status: "AVAILABLE", type: "CAR" },
        select: { id: true },
      });
      if (freeInstructor && freeCar) {
        const startsAt = istDateAt(16, 8, 0).toISOString();
        const nonTrialRefused = await apiRequest("/api/lessons", {
          method: "POST",
          cookie: learnerCookie,
          body: {
            learnerId: createdLearnerId,
            instructorId: freeInstructor.id,
            vehicleId: freeCar.id,
            startsAt,
            pickupAddress: "Karve Road, Kothrud, Pune",
            isTrial: false,
          },
        });
        expect(nonTrialRefused.status).toBe(422);

        const trialBooked = await apiRequest("/api/lessons", {
          method: "POST",
          cookie: learnerCookie,
          body: {
            learnerId: createdLearnerId,
            instructorId: freeInstructor.id,
            vehicleId: freeCar.id,
            startsAt,
            pickupAddress: "Karve Road, Kothrud, Pune",
            isTrial: true,
          },
        });
        expect(trialBooked.status).toBe(201);
        expect(trialBooked.body.isTrial).toBe(true);
      }

      const converted = await apiRequest(`/api/learners/${createdLearnerId}/convert`, {
        method: "POST",
        cookie: ownerCookie,
        body: { courseId: carCourse.id },
      });
      expect(converted.status).toBe(201);
      expect(converted.body.temporaryPassword).toBeNull();
      const enrollmentObj = converted.body.enrollment as Record<string, unknown>;
      expect(enrollmentObj.status).toBe("ACTIVE");
    } finally {
      if (createdLearnerId) {
        await prisma.lesson.deleteMany({ where: { learnerId: createdLearnerId } });
        await prisma.enrollment.deleteMany({ where: { learnerId: createdLearnerId } });
        await prisma.enquiry.deleteMany({ where: { learnerId: createdLearnerId } });
        await prisma.learner.deleteMany({ where: { id: createdLearnerId } });
      }
      if (createdUserId) {
        await prisma.user.deleteMany({ where: { id: createdUserId } });
      }
    }
  });
});
