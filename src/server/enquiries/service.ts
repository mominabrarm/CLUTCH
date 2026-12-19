import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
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
    createdAt: enquiry.createdAt.toISOString(),
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function createEnquiry(input: CreateEnquiryInput) {
  try {
    return await prisma.$transaction(async (tx) => {
      const learner = await tx.learner.create({
        data: {
          status: "PROSPECT",
          name: input.name,
          phone: input.phone,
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
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError("VALIDATION_FAILED", 400, "A learner with this phone already exists");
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
      throw new AppError("NOT_FOUND", 404, "Enquiry not found");
    }

    if (existing.status !== "NEW" && existing.status !== "TRIAL_BOOKED") {
      throw new AppError(
        "ILLEGAL_TRANSITION",
        409,
        `Cannot mark enquiry LOST from ${existing.status}`
      );
    }

    const claimed = await tx.enquiry.updateMany({
      where: { id: existing.id, status: { in: ["NEW", "TRIAL_BOOKED"] } },
      data: {
        status: "LOST",
        lostReason: input.lostReason,
      },
    });

    if (claimed.count === 0) {
      throw new AppError("ILLEGAL_TRANSITION", 409, "Enquiry status changed concurrently");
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
