import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";
import { AppError, isUniqueConstraintError } from "@/lib/errors";
import { firstName, publish } from "@/lib/events";
import { generateTemporaryPassword, hashPassword } from "@/lib/auth/password";
import type { Session } from "@/lib/auth/session";
import { getLearnerDues } from "@/server/billing/service";
import { markConverted } from "@/server/enquiries/service";
import type {
  ConvertLearnerInput,
  CreateLearnerInput,
  ListLearnersQuery,
  UploadDocumentsInput,
} from "@/server/learners/schemas";

const UPLOADS_ROOT = path.resolve(process.cwd(), "uploads", "learners");

const MIME_EXTENSIONS = new Map<string, string>([
  ["application/pdf", ".pdf"],
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);

const LEARNER_SELECT = {
  id: true,
  userId: true,
  status: true,
  name: true,
  phone: true,
  address: true,
  pickupAddress: true,
  vehicleType: true,
  llrIssueDate: true,
  prefersWomanInstructor: true,
  documentsComplete: true,
  idProofPath: true,
  addressProofPath: true,
  photoPath: true,
  createdAt: true,
  updatedAt: true,
} as const;

type LearnerRecord = {
  id: string;
  userId: string | null;
  status: "PROSPECT" | "ACTIVE";
  name: string;
  phone: string;
  address: string | null;
  pickupAddress: string | null;
  vehicleType: "CAR" | "SCOOTER";
  llrIssueDate: Date | null;
  prefersWomanInstructor: boolean;
  documentsComplete: boolean;
  idProofPath: string | null;
  addressProofPath: string | null;
  photoPath: string | null;
  createdAt: Date;
  updatedAt: Date;
};

function computeIsReady(ratings: number[]): boolean {
  if (ratings.length < 3) {
    return false;
  }
  return ratings.slice(0, 3).every((rating) => rating >= 4);
}

function serializeLearner(learner: LearnerRecord) {
  return {
    id: learner.id,
    userId: learner.userId,
    status: learner.status,
    name: learner.name,
    phone: learner.phone,
    address: learner.address,
    pickupAddress: learner.pickupAddress,
    vehicleType: learner.vehicleType,
    llrIssueDate: learner.llrIssueDate ? learner.llrIssueDate.toISOString() : null,
    prefersWomanInstructor: learner.prefersWomanInstructor,
    documentsComplete: learner.documentsComplete,
    idProofPath: learner.idProofPath,
    addressProofPath: learner.addressProofPath,
    photoPath: learner.photoPath,
    createdAt: learner.createdAt.toISOString(),
    updatedAt: learner.updatedAt.toISOString(),
  };
}

async function saveDocumentFile(learnerId: string, baseName: string, file: File): Promise<string> {
  const extension = MIME_EXTENSIONS.get(file.type);
  if (!extension) {
    throw new AppError("VALIDATION_FAILED", 400, "Upload a PDF, JPG, PNG, or WebP file.");
  }

  const learnerDir = path.resolve(UPLOADS_ROOT, learnerId);
  if (!learnerDir.startsWith(`${UPLOADS_ROOT}${path.sep}`)) {
    throw new AppError(
      "VALIDATION_FAILED",
      400,
      "Could not save the document because the learner link is invalid."
    );
  }

  await mkdir(learnerDir, { recursive: true });
  const fileName = `${baseName}${extension}`;
  const targetPath = path.join(learnerDir, fileName);
  const content = Buffer.from(await file.arrayBuffer());
  await writeFile(targetPath, content);

  return `uploads/learners/${learnerId}/${fileName}`;
}

export async function listLearners(query: ListLearnersQuery) {
  const search = query.q;
  const learners = await prisma.learner.findMany({
    where: search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { phone: { contains: search } },
          ],
        }
      : undefined,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      phone: true,
      status: true,
      documentsComplete: true,
      llrIssueDate: true,
      enrollments: {
        where: { status: { not: "PASSED" } },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          lessonsRemaining: true,
          status: true,
          course: {
            select: {
              name: true,
              lessonCount: true,
            },
          },
        },
      },
      lessons: {
        where: { progressNote: { isNot: null } },
        orderBy: { startsAt: "desc" },
        take: 3,
        select: {
          progressNote: {
            select: {
              rating: true,
            },
          },
        },
      },
    },
  });

  const items = learners.map((learner) => {
    const active = learner.enrollments[0];
    const ratings = learner.lessons
      .map((lesson) => lesson.progressNote?.rating)
      .filter((rating): rating is number => typeof rating === "number");

    return {
      id: learner.id,
      name: learner.name,
      phone: learner.phone,
      status: learner.status,
      documentsComplete: learner.documentsComplete,
      isReady: computeIsReady(ratings),
      llrIssueDate: learner.llrIssueDate ? learner.llrIssueDate.toISOString() : null,
      ...(active
        ? {
            activeEnrollment: {
              id: active.id,
              courseName: active.course.name,
              lessonsRemaining: active.lessonsRemaining,
              lessonCount: active.course.lessonCount,
              status: active.status,
            },
          }
        : {}),
    };
  });

  return { items };
}

export async function createLearner(input: CreateLearnerInput) {
  try {
    const learner = await prisma.learner.create({
      data: {
        status: "PROSPECT",
        name: input.name,
        phone: input.phone,
        address: input.address ?? null,
        pickupAddress: input.pickupAddress ?? null,
        vehicleType: input.vehicleType,
        llrIssueDate: input.llrIssueDate ? new Date(input.llrIssueDate) : null,
        prefersWomanInstructor: input.prefersWomanInstructor,
        documentsComplete: false,
      },
      select: LEARNER_SELECT,
    });

    return serializeLearner(learner);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        "VALIDATION_FAILED",
        400,
        "A learner with this phone number is already registered."
      );
    }
    throw error;
  }
}

export async function getLearnerById(learnerId: string, session: Session) {
  if (session.role === "LEARNER" && (!session.learnerId || session.learnerId !== learnerId)) {
    throw new AppError("FORBIDDEN", 403, "You can only view your own profile.");
  }

  const learner = await prisma.learner.findUnique({
    where: { id: learnerId },
    select: {
      ...LEARNER_SELECT,
      enrollments: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          learnerId: true,
          courseId: true,
          lessonsRemaining: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          course: {
            select: {
              id: true,
              name: true,
              vehicleType: true,
              price: true,
              lessonCount: true,
              lessonMinutes: true,
              extraLessonPrice: true,
              includesLicenceService: true,
            },
          },
        },
      },
      lessons: {
        orderBy: { startsAt: "desc" },
        select: {
          id: true,
          learnerId: true,
          enrollmentId: true,
          instructorId: true,
          vehicleId: true,
          startsAt: true,
          endsAt: true,
          status: true,
          isTrial: true,
          isExtra: true,
          chargeAmount: true,
          pickupAddress: true,
          instructor: { select: { id: true, name: true } },
          vehicle: { select: { id: true, registration: true, nickname: true, makeModel: true } },
          progressNote: {
            select: {
              id: true,
              lessonId: true,
              skills: true,
              rating: true,
              comment: true,
              createdAt: true,
              updatedAt: true,
            },
          },
        },
      },
      licenceTests: {
        orderBy: [{ testDate: "desc" }, { attemptNumber: "desc" }],
        select: {
          id: true,
          enrollmentId: true,
          vehicleId: true,
          testDate: true,
          attemptNumber: true,
          result: true,
          createdAt: true,
          vehicle: { select: { registration: true, nickname: true, makeModel: true } },
        },
      },
    },
  });

  if (!learner) {
    throw new AppError("NOT_FOUND", 404, "We could not find that learner.");
  }

  const enrollments = learner.enrollments.map((enrollment) => ({
    id: enrollment.id,
    learnerId: enrollment.learnerId,
    courseId: enrollment.courseId,
    lessonsRemaining: enrollment.lessonsRemaining,
    status: enrollment.status,
    createdAt: enrollment.createdAt.toISOString(),
    updatedAt: enrollment.updatedAt.toISOString(),
    course: {
      id: enrollment.course.id,
      name: enrollment.course.name,
      vehicleType: enrollment.course.vehicleType,
      price: enrollment.course.price.toFixed(2),
      lessonCount: enrollment.course.lessonCount,
      lessonMinutes: enrollment.course.lessonMinutes,
      extraLessonPrice: enrollment.course.extraLessonPrice.toFixed(2),
      includesLicenceService: enrollment.course.includesLicenceService,
    },
  }));

  const lessons = learner.lessons.map((lesson) => ({
    id: lesson.id,
    learnerId: lesson.learnerId,
    enrollmentId: lesson.enrollmentId,
    instructorId: lesson.instructorId,
    instructorName: lesson.instructor.name,
    vehicleId: lesson.vehicleId,
    vehicleRegistration: lesson.vehicle.registration,
    vehicleName: lesson.vehicle.nickname ?? lesson.vehicle.registration,
    makeModel: lesson.vehicle.makeModel,
    startsAt: lesson.startsAt.toISOString(),
    endsAt: lesson.endsAt.toISOString(),
    status: lesson.status,
    isTrial: lesson.isTrial,
    isExtra: lesson.isExtra,
    chargeAmount: lesson.chargeAmount.toFixed(2),
    pickupAddress: lesson.pickupAddress,
  }));

  const progressNotes = learner.lessons.flatMap((lesson) => {
    if (!lesson.progressNote) {
      return [];
    }
    return [
      {
        id: lesson.progressNote.id,
        lessonId: lesson.progressNote.lessonId,
        skills: lesson.progressNote.skills,
        rating: lesson.progressNote.rating,
        comment: lesson.progressNote.comment,
        createdAt: lesson.progressNote.createdAt.toISOString(),
        updatedAt: lesson.progressNote.updatedAt.toISOString(),
      },
    ];
  });

  const licenceTests = learner.licenceTests.map((test) => ({
    id: test.id,
    enrollmentId: test.enrollmentId,
    vehicleId: test.vehicleId,
    vehicleRegistration: test.vehicle.registration,
    vehicleName: test.vehicle.nickname ?? test.vehicle.registration,
    makeModel: test.vehicle.makeModel,
    testDate: test.testDate.toISOString(),
    attemptNumber: test.attemptNumber,
    result: test.result,
    createdAt: test.createdAt.toISOString(),
  }));

  const ratings = progressNotes.map((note) => note.rating);
  const dues = await getLearnerDues(prisma, learnerId);

  return {
    ...serializeLearner(learner),
    enrollments,
    lessons,
    progressNotes,
    licenceTests,
    isReady: computeIsReady(ratings),
    dues: dues.toFixed(2),
  };
}

export async function convertLearner(learnerId: string, input: ConvertLearnerInput) {
  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);

  try {
    const committed = await prisma.$transaction(async (tx) => {
      const learner = await tx.learner.findUnique({
        where: { id: learnerId },
        select: { id: true, status: true, name: true, phone: true, userId: true },
      });

      if (!learner) {
        throw new AppError("NOT_FOUND", 404, "We could not find that learner.");
      }

      if (learner.status !== "PROSPECT" || learner.userId !== null) {
        throw new AppError(
          "ILLEGAL_TRANSITION",
          409,
          "This learner is already enrolled and cannot be converted again."
        );
      }

      const course = await tx.course.findUnique({
        where: { id: input.courseId },
        select: { id: true, lessonCount: true },
      });

      if (!course) {
        throw new AppError("NOT_FOUND", 404, "We could not find the selected course.");
      }

      const user = await tx.user.create({
        data: {
          name: learner.name,
          phone: learner.phone,
          role: "LEARNER",
          passwordHash,
          isActive: true,
          mustChangePassword: true,
        },
        select: { id: true },
      });

      const updated = await tx.learner.updateMany({
        where: { id: learner.id, status: "PROSPECT", userId: null },
        data: { status: "ACTIVE", userId: user.id },
      });

      if (updated.count === 0) {
        throw new AppError(
          "ILLEGAL_TRANSITION",
          409,
          "This learner is already enrolled and cannot be converted again."
        );
      }

      await markConverted(tx, learner.id);

      const enrollment = await tx.enrollment.create({
        data: {
          learnerId: learner.id,
          courseId: course.id,
          lessonsRemaining: course.lessonCount,
          status: "ACTIVE",
        },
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
        learnerName: learner.name,
        payload: {
          enrollment: {
            id: enrollment.id,
            learnerId: enrollment.learnerId,
            courseId: enrollment.courseId,
            lessonsRemaining: enrollment.lessonsRemaining,
            status: enrollment.status,
            createdAt: enrollment.createdAt.toISOString(),
            updatedAt: enrollment.updatedAt.toISOString(),
          },
          temporaryPassword,
        },
      };
    });

    publish({
      type: "learner.converted",
      at: new Date().toISOString(),
      learnerId: committed.payload.enrollment.learnerId,
      message: `${firstName(committed.learnerName)} became an active learner.`,
    });

    return committed.payload;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        "VALIDATION_FAILED",
        400,
        "Another login account already uses this learner's phone number."
      );
    }
    throw error;
  }
}

export async function uploadLearnerDocuments(learnerId: string, input: UploadDocumentsInput) {
  const existing = await prisma.learner.findUnique({
    where: { id: learnerId },
    select: {
      id: true,
      idProofPath: true,
      addressProofPath: true,
      photoPath: true,
    },
  });

  if (!existing) {
    throw new AppError("NOT_FOUND", 404, "We could not find that learner.");
  }

  const idProofPath = input.idProof
    ? await saveDocumentFile(learnerId, "id-proof", input.idProof)
    : existing.idProofPath;
  const addressProofPath = input.addressProof
    ? await saveDocumentFile(learnerId, "address-proof", input.addressProof)
    : existing.addressProofPath;
  const photoPath = input.photo
    ? await saveDocumentFile(learnerId, "photo", input.photo)
    : existing.photoPath;

  const isDocumentsComplete = Boolean(idProofPath && addressProofPath && photoPath);

  const updated = await prisma.learner.update({
    where: { id: learnerId },
    data: {
      idProofPath,
      addressProofPath,
      photoPath,
      documentsComplete: isDocumentsComplete,
    },
    select: LEARNER_SELECT,
  });

  return serializeLearner(updated);
}

const SHARE_LINK_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export async function createShareLink(learnerId: string, session: Session) {
  if (session.role === "LEARNER" && (!session.learnerId || session.learnerId !== learnerId)) {
    throw new AppError(
      "FORBIDDEN",
      403,
      "You can only create a progress link for your own profile."
    );
  }

  const learner = await prisma.learner.findUnique({
    where: { id: learnerId },
    select: { id: true },
  });

  if (!learner) {
    throw new AppError("NOT_FOUND", 404, "We could not find that learner.");
  }

  const token = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + SHARE_LINK_TTL_MS);

  await prisma.shareLink.create({
    data: {
      learnerId: learner.id,
      token,
      expiresAt,
    },
  });

  return {
    token,
    url: `/share/${token}`,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function getSharedProgressByToken(token: string) {
  const shareLink = await prisma.shareLink.findUnique({
    where: { token },
    select: {
      expiresAt: true,
      learner: {
        select: {
          name: true,
          enrollments: {
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              status: true,
              course: {
                select: {
                  name: true,
                  lessonCount: true,
                },
              },
            },
          },
          lessons: {
            orderBy: { startsAt: "desc" },
            select: {
              enrollmentId: true,
              status: true,
              isExtra: true,
              isTrial: true,
              startsAt: true,
              progressNote: {
                select: {
                  skills: true,
                  rating: true,
                  comment: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!shareLink || shareLink.expiresAt.getTime() < Date.now()) {
    throw new AppError("NOT_FOUND", 404, "This progress link is invalid or has expired.");
  }

  const enrollment =
    shareLink.learner.enrollments.find((item) => item.status === "ACTIVE") ??
    shareLink.learner.enrollments[0];

  const lessonsDone = enrollment
    ? shareLink.learner.lessons.filter(
        (lesson) =>
          lesson.enrollmentId === enrollment.id &&
          lesson.status === "COMPLETED" &&
          !lesson.isExtra &&
          !lesson.isTrial
      ).length
    : 0;

  const notes = shareLink.learner.lessons.flatMap((lesson) => {
    if (!lesson.progressNote) {
      return [];
    }
    return [
      {
        date: lesson.startsAt.toISOString(),
        skills: lesson.progressNote.skills,
        rating: lesson.progressNote.rating,
        comment: lesson.progressNote.comment,
      },
    ];
  });

  return {
    learnerName: shareLink.learner.name,
    courseName: enrollment ? enrollment.course.name : null,
    lessonsDone,
    lessonCount: enrollment ? enrollment.course.lessonCount : 0,
    isReady: computeIsReady(notes.map((note) => note.rating)),
    notes,
  };
}
