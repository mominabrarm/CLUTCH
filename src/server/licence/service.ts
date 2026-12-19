import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { getLearnerDues } from "@/server/billing/service";
import type { BookLicenceTestInput, RecordTestResultInput } from "@/server/licence/schemas";

const MIN_LLR_WAIT_DAYS = 30;
const MAX_LLR_VALIDITY_MONTHS = 6;
const ZERO = new Prisma.Decimal("0");
const BOOKABLE_STATUSES = ["COURSE_DONE", "FAILED"] as const;

function toUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function addUtcDays(date: Date, days: number): Date {
  const result = new Date(date.getTime());
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function addUtcMonths(date: Date, months: number): Date {
  const totalMonths = date.getUTCFullYear() * 12 + date.getUTCMonth() + months;
  const year = Math.floor(totalMonths / 12);
  const month = totalMonths % 12;
  const lastDayOfTargetMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(date.getUTCDate(), lastDayOfTargetMonth);
  return new Date(Date.UTC(year, month, day));
}

// Compare UTC calendar days so time-of-day offsets never shift the 30-day or 6-month licence window.
function assertLicenceWindow(llrIssueDate: Date | null, testDate: Date): void {
  if (!llrIssueDate) {
    throw new AppError(
      "NO_LLR_ON_FILE",
      422,
      "Learner's licence issue date is required before booking a test"
    );
  }

  const llrDay = toUtcDay(llrIssueDate);
  const testDay = toUtcDay(testDate);

  const earliestEligible = addUtcDays(llrDay, MIN_LLR_WAIT_DAYS);
  if (testDay < earliestEligible) {
    throw new AppError(
      "LICENCE_NOT_ELIGIBLE",
      422,
      "Test date must be at least 30 days after the learner's licence issue date"
    );
  }

  const latestEligible = addUtcMonths(llrDay, MAX_LLR_VALIDITY_MONTHS);
  if (testDay > latestEligible) {
    throw new AppError(
      "LICENCE_EXPIRED",
      422,
      "Learner's licence expires 6 months after issue date"
    );
  }
}

function serializeEnrollment(enrollment: {
  id: string;
  learnerId: string;
  courseId: string;
  lessonsRemaining: number;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: enrollment.id,
    learnerId: enrollment.learnerId,
    courseId: enrollment.courseId,
    lessonsRemaining: enrollment.lessonsRemaining,
    status: enrollment.status,
    createdAt: enrollment.createdAt.toISOString(),
    updatedAt: enrollment.updatedAt.toISOString(),
  };
}

export async function bookLicenceTest(enrollmentId: string, input: BookLicenceTestInput) {
  const testDate = new Date(input.testDate);

  return prisma.$transaction(async (tx) => {
    const enrollment = await tx.enrollment.findUnique({
      where: { id: enrollmentId },
      select: {
        id: true,
        learnerId: true,
        status: true,
        learner: { select: { llrIssueDate: true } },
      },
    });

    if (!enrollment) {
      throw new AppError("NOT_FOUND", 404, "Enrollment not found");
    }

    if (enrollment.status !== "COURSE_DONE" && enrollment.status !== "FAILED") {
      throw new AppError(
        "ILLEGAL_TRANSITION",
        409,
        "Test can only be booked when enrollment is COURSE_DONE or FAILED"
      );
    }

    assertLicenceWindow(enrollment.learner.llrIssueDate, testDate);

    const dues = await getLearnerDues(tx, enrollment.learnerId);
    if (dues.gt(ZERO)) {
      throw new AppError(
        "BALANCE_DUE",
        422,
        "Clear remaining balance before booking a licence test",
        { dues: dues.toFixed(2) }
      );
    }

    let vehicleId = input.vehicleId;
    if (vehicleId) {
      const vehicle = await tx.vehicle.findUnique({
        where: { id: vehicleId },
        select: { id: true },
      });
      if (!vehicle) {
        throw new AppError("NOT_FOUND", 404, "Vehicle not found");
      }
    } else {
      const mostUsed = await tx.lesson.groupBy({
        by: ["vehicleId"],
        where: { learnerId: enrollment.learnerId, status: "COMPLETED" },
        _count: { vehicleId: true },
        orderBy: { _count: { vehicleId: "desc" } },
        take: 1,
      });
      const topVehicle = mostUsed[0];
      if (!topVehicle) {
        throw new AppError(
          "VALIDATION_FAILED",
          400,
          "No completed lessons found; specify a test vehicle"
        );
      }
      vehicleId = topVehicle.vehicleId;
    }

    const claimed = await tx.enrollment.updateMany({
      where: { id: enrollment.id, status: { in: [...BOOKABLE_STATUSES] } },
      data: { status: "TEST_BOOKED" },
    });

    if (claimed.count === 0) {
      throw new AppError("ILLEGAL_TRANSITION", 409, "Enrollment status changed concurrently");
    }

    const previousAttempts = await tx.licenceTest.count({
      where: { enrollmentId: enrollment.id },
    });

    const licenceTest = await tx.licenceTest.create({
      data: {
        learnerId: enrollment.learnerId,
        enrollmentId: enrollment.id,
        vehicleId,
        testDate,
        attemptNumber: previousAttempts + 1,
        result: null,
      },
      select: {
        id: true,
        testDate: true,
        vehicleId: true,
        attemptNumber: true,
      },
    });

    const updatedEnrollment = await tx.enrollment.findUniqueOrThrow({
      where: { id: enrollment.id },
      select: {
        id: true,
        learnerId: true,
        courseId: true,
        lessonsRemaining: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return {
      licenceTest: {
        id: licenceTest.id,
        testDate: licenceTest.testDate.toISOString(),
        vehicleId: licenceTest.vehicleId,
        attemptNumber: licenceTest.attemptNumber,
      },
      enrollment: serializeEnrollment(updatedEnrollment),
    };
  });
}

export async function recordLicenceTestResult(licenceTestId: string, input: RecordTestResultInput) {
  return prisma.$transaction(async (tx) => {
    const licenceTest = await tx.licenceTest.findUnique({
      where: { id: licenceTestId },
      select: {
        id: true,
        enrollmentId: true,
        result: true,
        enrollment: { select: { status: true } },
      },
    });

    if (!licenceTest) {
      throw new AppError("NOT_FOUND", 404, "Licence test not found");
    }

    if (licenceTest.result !== null) {
      throw new AppError("ILLEGAL_TRANSITION", 409, "Test result has already been recorded");
    }

    if (licenceTest.enrollment.status !== "TEST_BOOKED") {
      throw new AppError(
        "ILLEGAL_TRANSITION",
        409,
        "Enrollment is not awaiting a licence test result"
      );
    }

    const claimedTest = await tx.licenceTest.updateMany({
      where: { id: licenceTest.id, result: null },
      data: { result: input.result },
    });

    if (claimedTest.count === 0) {
      throw new AppError("ILLEGAL_TRANSITION", 409, "Test result has already been recorded");
    }

    const claimedEnrollment = await tx.enrollment.updateMany({
      where: { id: licenceTest.enrollmentId, status: "TEST_BOOKED" },
      data: { status: input.result },
    });

    if (claimedEnrollment.count === 0) {
      throw new AppError("ILLEGAL_TRANSITION", 409, "Enrollment status changed concurrently");
    }

    const updatedEnrollment = await tx.enrollment.findUniqueOrThrow({
      where: { id: licenceTest.enrollmentId },
      select: {
        id: true,
        learnerId: true,
        courseId: true,
        lessonsRemaining: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return {
      enrollment: serializeEnrollment(updatedEnrollment),
      offerNextCourse: input.result === "PASSED",
    };
  });
}
