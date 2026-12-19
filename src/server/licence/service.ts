import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { firstName, formatEventDateShortIST, publish } from "@/lib/events";
import { formatDateIST, formatRupees } from "@/lib/format";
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
function assertLicenceWindow(learnerName: string, llrIssueDate: Date | null, testDate: Date): void {
  if (!llrIssueDate) {
    throw new AppError(
      "NO_LLR_ON_FILE",
      422,
      `${learnerName} does not have a learner's licence issue date on file yet. Add it before booking a test.`
    );
  }

  const llrDay = toUtcDay(llrIssueDate);
  const testDay = toUtcDay(testDate);

  const earliestEligible = addUtcDays(llrDay, MIN_LLR_WAIT_DAYS);
  if (testDay < earliestEligible) {
    throw new AppError(
      "LICENCE_NOT_ELIGIBLE",
      422,
      `${learnerName} can book a test from ${formatDateIST(earliestEligible)} (30 days after the learner's licence).`
    );
  }

  const latestEligible = addUtcMonths(llrDay, MAX_LLR_VALIDITY_MONTHS);
  if (testDay > latestEligible) {
    throw new AppError(
      "LICENCE_EXPIRED",
      422,
      `${learnerName}'s learner's licence expired on ${formatDateIST(latestEligible)} (6 months after it was issued). Renew it before booking a test.`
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

  const committed = await prisma.$transaction(async (tx) => {
    const enrollment = await tx.enrollment.findUnique({
      where: { id: enrollmentId },
      select: {
        id: true,
        learnerId: true,
        status: true,
        learner: { select: { name: true, llrIssueDate: true } },
      },
    });

    if (!enrollment) {
      throw new AppError("NOT_FOUND", 404, "We could not find that enrollment.");
    }

    const learnerName = enrollment.learner.name;

    if (enrollment.status !== "COURSE_DONE" && enrollment.status !== "FAILED") {
      throw new AppError(
        "ILLEGAL_TRANSITION",
        409,
        `${learnerName} can book a driving test only after finishing the course or retrying after a failed test.`
      );
    }

    assertLicenceWindow(learnerName, enrollment.learner.llrIssueDate, testDate);

    const dues = await getLearnerDues(tx, enrollment.learnerId);
    if (dues.gt(ZERO)) {
      throw new AppError(
        "BALANCE_DUE",
        422,
        `${learnerName} still has ${formatRupees(dues.toFixed(2))} pending. Clear the balance before booking a driving test.`,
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
        throw new AppError("NOT_FOUND", 404, "We could not find the selected vehicle.");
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
          `${learnerName} has no completed lessons yet, so please pick a vehicle for the test.`
        );
      }
      vehicleId = topVehicle.vehicleId;
    }

    const claimed = await tx.enrollment.updateMany({
      where: { id: enrollment.id, status: { in: [...BOOKABLE_STATUSES] } },
      data: { status: "TEST_BOOKED" },
    });

    if (claimed.count === 0) {
      throw new AppError(
        "ILLEGAL_TRANSITION",
        409,
        `${learnerName}'s enrollment was just updated by someone else. Please refresh and try again.`
      );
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
      learnerName,
      payload: {
        licenceTest: {
          id: licenceTest.id,
          testDate: licenceTest.testDate.toISOString(),
          vehicleId: licenceTest.vehicleId,
          attemptNumber: licenceTest.attemptNumber,
        },
        enrollment: serializeEnrollment(updatedEnrollment),
      },
    };
  });

  publish({
    type: "licence_test.booked",
    at: new Date().toISOString(),
    learnerId: committed.payload.enrollment.learnerId,
    message: `Licence test booked for ${firstName(committed.learnerName)} on ${formatEventDateShortIST(committed.payload.licenceTest.testDate)}.`,
  });

  return committed.payload;
}

export async function recordLicenceTestResult(licenceTestId: string, input: RecordTestResultInput) {
  const committed = await prisma.$transaction(async (tx) => {
    const licenceTest = await tx.licenceTest.findUnique({
      where: { id: licenceTestId },
      select: {
        id: true,
        enrollmentId: true,
        result: true,
        enrollment: { select: { status: true, learner: { select: { name: true } } } },
      },
    });

    if (!licenceTest) {
      throw new AppError("NOT_FOUND", 404, "We could not find that driving test.");
    }

    if (licenceTest.result !== null) {
      throw new AppError(
        "ILLEGAL_TRANSITION",
        409,
        "A result has already been saved for this driving test."
      );
    }

    if (licenceTest.enrollment.status !== "TEST_BOOKED") {
      throw new AppError(
        "ILLEGAL_TRANSITION",
        409,
        "This enrollment is not waiting for a driving test result."
      );
    }

    const claimedTest = await tx.licenceTest.updateMany({
      where: { id: licenceTest.id, result: null },
      data: { result: input.result },
    });

    if (claimedTest.count === 0) {
      throw new AppError(
        "ILLEGAL_TRANSITION",
        409,
        "A result has already been saved for this driving test."
      );
    }

    const claimedEnrollment = await tx.enrollment.updateMany({
      where: { id: licenceTest.enrollmentId, status: "TEST_BOOKED" },
      data: { status: input.result },
    });

    if (claimedEnrollment.count === 0) {
      throw new AppError(
        "ILLEGAL_TRANSITION",
        409,
        "This driving test was just updated by someone else. Please refresh and try again."
      );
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
      learnerName: licenceTest.enrollment.learner.name,
      payload: {
        enrollment: serializeEnrollment(updatedEnrollment),
        offerNextCourse: input.result === "PASSED",
      },
    };
  });

  publish({
    type: "licence_test.result",
    at: new Date().toISOString(),
    learnerId: committed.payload.enrollment.learnerId,
    message: `${firstName(committed.learnerName)} ${input.result === "PASSED" ? "passed" : "did not pass"} the licence test.`,
  });

  return committed.payload;
}
