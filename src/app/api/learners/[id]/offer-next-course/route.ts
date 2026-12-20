import { requireSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { firstName, publish } from "@/lib/events";
import { ok, withErrors } from "@/lib/http";

function resolveNextCourseName(courseName: string, vehicleType: "CAR" | "SCOOTER"): string {
  const lower = courseName.toLowerCase();
  if (lower.includes("two-wheeler") || vehicleType === "SCOOTER") {
    return "Car Learner";
  }
  return "Refresher";
}

export const POST = withErrors(async (_req: Request, context: { params: { id: string } }) => {
  await requireSession(["OWNER", "STAFF"]);
  const learner = await prisma.learner.findUnique({
    where: { id: context.params.id },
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
    include: {
      learner: { select: { name: true, phone: true } },
    },
  });

  publish({
    type: "enquiry.created",
    at: new Date().toISOString(),
    learnerId: learner.id,
    message: `Next-course enquiry (${nextCourseName}) created for ${firstName(learner.name)}.`,
  });

  return ok(
    {
      enquiry: {
        id: enquiry.id,
        learnerId: enquiry.learnerId,
        name: enquiry.learner.name,
        phone: enquiry.learner.phone,
        source: enquiry.source,
        status: enquiry.status,
        lostReason: enquiry.lostReason,
        interestedCourseName: enquiry.interestedCourseName,
        createdAt: enquiry.createdAt.toISOString(),
      },
      nextCourseName,
    },
    201
  );
});
