import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AppError, getDuplicateContactMessage, isUniqueConstraintError } from "@/lib/errors";
import { firstName, publish } from "@/lib/events";
import type {
  CreateEnquiryInput,
  ListEnquiriesQuery,
  MarkEnquiryLostInput,
} from "@/server/enquiries/schemas";

const enquiryInclude = {
  learner: {
    select: {
      name: true,
      phone: true,
    },
  },
} satisfies Prisma.EnquiryInclude;

type EnquiryWithLearner = Prisma.EnquiryGetPayload<{ include: typeof enquiryInclude }>;

function formatEnquiryItem(enquiry: EnquiryWithLearner) {
  return {
    id: enquiry.id,
    learnerId: enquiry.learnerId,
    name: enquiry.learner.name,
    phone: enquiry.learner.phone,
    source: enquiry.source,
    status: enquiry.status,
    lostReason: enquiry.lostReason,
    interestedCourseName: enquiry.interestedCourseName,
    createdAt: enquiry.createdAt.toISOString(),
  };
}

export async function createEnquiry(input: CreateEnquiryInput) {
  try {
    const result = await prisma.$transaction(async (tx) => {
      const learner = await tx.learner.create({
        data: {
          status: "PROSPECT",
          name: input.name,
          phone: input.phone,
          dateOfBirth: input.dateOfBirth ? new Date(`${input.dateOfBirth}T00:00:00.000Z`) : null,
          llrNumber: input.llrNumber ?? null,
          pickupAddress: input.pickupAddress ?? null,
          vehicleType: input.vehicleType,
          llrIssueDate: input.llrIssueDate ? new Date(input.llrIssueDate) : null,
          prefersWomanInstructor: input.prefersWomanInstructor,
          documentsComplete: false,
        },
        select: { id: true, name: true, phone: true },
      });

      const enquiry = await tx.enquiry.create({
        data: {
          learnerId: learner.id,
          source: input.source,
          status: "NEW",
          lostReason: null,
        },
        include: enquiryInclude,
      });

      return {
        enquiry: formatEnquiryItem(enquiry),
        learnerId: learner.id,
      };
    });

    publish({
      type: "enquiry.created",
      at: new Date().toISOString(),
      learnerId: result.learnerId,
      message: `New enquiry from ${firstName(result.enquiry.name)}.`,
    });

    return result;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError("VALIDATION_FAILED", 400, getDuplicateContactMessage(error));
    }
    throw error;
  }
}

export async function listEnquiries(query: ListEnquiriesQuery) {
  const enquiries = await prisma.enquiry.findMany({
    where: query.status ? { status: query.status } : undefined,
    include: enquiryInclude,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  return { items: enquiries.map(formatEnquiryItem) };
}

export async function markEnquiryLost(enquiryId: string, input: MarkEnquiryLostInput) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.enquiry.findUnique({
      where: { id: enquiryId },
      select: { id: true, status: true },
    });

    if (!existing) {
      throw new AppError("NOT_FOUND", 404, "We could not find that enquiry.");
    }

    if (existing.status === "CONVERTED") {
      throw new AppError(
        "ILLEGAL_TRANSITION",
        409,
        "This enquiry has already been converted to a learner, so it cannot be marked lost."
      );
    }

    if (existing.status !== "NEW" && existing.status !== "TRIAL_BOOKED") {
      throw new AppError("ILLEGAL_TRANSITION", 409, "This enquiry is already marked as lost.");
    }

    const claimed = await tx.enquiry.updateMany({
      where: { id: existing.id, status: { in: ["NEW", "TRIAL_BOOKED"] } },
      data: {
        status: "LOST",
        lostReason: input.lostReason,
      },
    });

    if (claimed.count === 0) {
      throw new AppError(
        "ILLEGAL_TRANSITION",
        409,
        "This enquiry was just updated by someone else. Please refresh and try again."
      );
    }

    return tx.enquiry.findUniqueOrThrow({
      where: { id: existing.id },
      include: enquiryInclude,
    });
  });

  return formatEnquiryItem(updated);
}

export async function markTrialBooked(
  tx: Prisma.TransactionClient,
  learnerId: string
): Promise<void> {
  await tx.enquiry.updateMany({
    where: { learnerId, status: "NEW" },
    data: { status: "TRIAL_BOOKED" },
  });
}

export async function markConverted(
  tx: Prisma.TransactionClient,
  learnerId: string
): Promise<void> {
  await tx.enquiry.updateMany({
    where: { learnerId, status: { in: ["NEW", "TRIAL_BOOKED"] } },
    data: { status: "CONVERTED", lostReason: null },
  });
}

function resolveNextCourseName(courseName: string, vehicleType: "CAR" | "SCOOTER"): string {
  const lower = courseName.toLowerCase();
  if (lower.includes("two-wheeler") || vehicleType === "SCOOTER") {
    return "Car Learner";
  }
  return "Refresher";
}

export async function offerNextCourse(learnerId: string) {
  const learner = await prisma.learner.findUnique({
    where: { id: learnerId },
    select: {
      id: true,
      name: true,
      enrollments: {
        where: { status: "PASSED" },
        orderBy: { updatedAt: "desc" },
        take: 1,
        select: {
          course: { select: { name: true, vehicleType: true } },
        },
      },
    },
  });
  if (!learner) {
    throw new AppError("NOT_FOUND", 404, "We could not find that learner.");
  }
  const passedEnrollment = learner.enrollments[0];
  if (!passedEnrollment) {
    throw new AppError(
      "ILLEGAL_TRANSITION",
      409,
      "This learner has not passed a licence test yet."
    );
  }

  const nextCourseName = resolveNextCourseName(
    passedEnrollment.course.name,
    passedEnrollment.course.vehicleType
  );

  const existingOpen = await prisma.enquiry.findFirst({
    where: {
      learnerId: learner.id,
      status: { in: ["NEW", "TRIAL_BOOKED"] },
      interestedCourseName: nextCourseName,
    },
    select: { id: true },
  });
  if (existingOpen) {
    throw new AppError(
      "ILLEGAL_TRANSITION",
      409,
      `An open enquiry for ${nextCourseName} already exists for ${learner.name}.`
    );
  }

  const enquiry = await prisma.enquiry.create({
    data: {
      learnerId: learner.id,
      source: "WALK_IN",
      status: "NEW",
      interestedCourseName: nextCourseName,
    },
    include: enquiryInclude,
  });

  publish({
    type: "enquiry.created",
    at: new Date().toISOString(),
    learnerId: learner.id,
    message: `Next-course enquiry (${nextCourseName}) created for ${firstName(learner.name)}.`,
  });

  return {
    enquiry: formatEnquiryItem(enquiry),
    nextCourseName,
  };
}
