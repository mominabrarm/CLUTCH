import { randomBytes } from "node:crypto";
import path from "node:path";
import type { DocumentType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AppError, getDuplicateContactMessage, isUniqueConstraintError } from "@/lib/errors";
import { firstName, publish } from "@/lib/events";
import { getDateOfBirthError } from "@/lib/validation";
import { generateTemporaryPassword, hashPassword } from "@/lib/auth/password";
import type { Session } from "@/lib/auth/session";
import { getLearnerDues } from "@/server/billing/service";
import { markConverted } from "@/server/enquiries/service";
import { computeReadyForLlTest } from "@/lib/practice-questions";
import type {
  ConvertLearnerInput,
  CreateLearnerInput,
  ListLearnersQuery,
  SignEnrollmentInput,
  UpdateLearnerInput,
  UploadDocumentsInput,
} from "@/server/learners/schemas";

const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024;
const ALLOWED_DOCUMENT_MIMES = new Set(["image/jpeg", "image/png", "application/pdf"]);
const ALLOWED_PHOTO_MIMES = new Set(["image/jpeg", "image/png"]);

const LEARNER_SELECT = {
  id: true,
  userId: true,
  status: true,
  name: true,
  phone: true,
  address: true,
  pickupAddress: true,
  vehicleType: true,
  dateOfBirth: true,
  llrNumber: true,
  llrIssueDate: true,
  preferredCourseId: true,
  preferredCourse: { select: { name: true } },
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
  dateOfBirth: Date | null;
  llrNumber: string | null;
  llrIssueDate: Date | null;
  preferredCourseId: string | null;
  preferredCourse: { name: string } | null;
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
    dateOfBirth: learner.dateOfBirth ? learner.dateOfBirth.toISOString().slice(0, 10) : null,
    llrNumber: learner.llrNumber,
    llrIssueDate: learner.llrIssueDate ? learner.llrIssueDate.toISOString() : null,
    preferredCourseId: learner.preferredCourseId,
    preferredCourseName: learner.preferredCourse?.name ?? null,
    prefersWomanInstructor: learner.prefersWomanInstructor,
    documentsComplete: learner.documentsComplete,
    idProofPath: learner.idProofPath,
    addressProofPath: learner.addressProofPath,
    photoPath: learner.photoPath,
    createdAt: learner.createdAt.toISOString(),
    updatedAt: learner.updatedAt.toISOString(),
  };
}

function sanitizeFileName(name: string, fallback: string): string {
  const base = path
    .basename(name || fallback)
    .replace(/[\r\n"\\/]+/g, "_")
    .trim();
  return base.slice(0, 120) || fallback;
}

function computeDocumentChecklist(
  docs: Array<{ type: DocumentType }>,
  enrollments: Array<{ signedAt: Date | null }>
) {
  const idProof = docs.some((doc) => doc.type === "ID_PROOF");
  const addressProof = docs.some((doc) => doc.type === "ADDRESS_PROOF");
  const photo = docs.some((doc) => doc.type === "PHOTO");
  const signed = enrollments.some((enr) => enr.signedAt !== null);
  return {
    idProof,
    addressProof,
    photo,
    signed,
    allComplete: idProof && addressProof && photo && signed,
  };
}

async function syncLearnerDocumentsComplete(
  tx: typeof prisma | Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  learnerId: string
): Promise<boolean> {
  const [docs, signedEnrollment] = await Promise.all([
    tx.learnerDocument.findMany({
      where: { learnerId },
      select: { type: true },
    }),
    tx.enrollment.findFirst({
      where: { learnerId, signedAt: { not: null } },
      select: { id: true },
    }),
  ]);
  const hasId = docs.some((d) => d.type === "ID_PROOF");
  const hasAddress = docs.some((d) => d.type === "ADDRESS_PROOF");
  const hasPhoto = docs.some((d) => d.type === "PHOTO");
  const allComplete = hasId && hasAddress && hasPhoto && Boolean(signedEnrollment);
  await tx.learner.update({
    where: { id: learnerId },
    data: { documentsComplete: allComplete },
  });
  return allComplete;
}

async function readValidatedDocumentBytes(
  file: File,
  type: DocumentType,
  label: string
): Promise<{ fileName: string; mimeType: string; bytes: Buffer }> {
  const allowed = type === "PHOTO" ? ALLOWED_PHOTO_MIMES : ALLOWED_DOCUMENT_MIMES;
  if (!allowed.has(file.type)) {
    throw new AppError(
      "VALIDATION_FAILED",
      400,
      type === "PHOTO"
        ? `${label} must be a JPG or PNG image.`
        : `${label} must be a JPG, PNG, or PDF file.`
    );
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length === 0) {
    throw new AppError("VALIDATION_FAILED", 400, `${label} cannot be empty.`);
  }
  if (bytes.length > MAX_DOCUMENT_BYTES) {
    throw new AppError("VALIDATION_FAILED", 400, `${label} must be 2 MB or smaller.`);
  }
  const ext =
    file.type === "application/pdf" ? ".pdf" : file.type === "image/png" ? ".png" : ".jpg";
  const fileName = sanitizeFileName(file.name, `${type.toLowerCase()}${ext}`);
  return { fileName, mimeType: file.type, bytes };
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
      practiceAttempts: {
        orderBy: { createdAt: "desc" },
        take: 2,
        select: {
          score: true,
          total: true,
        },
      },
    },
  });

  const allItems = learners.map((learner) => {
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
      readyForLlTest: computeReadyForLlTest(learner.practiceAttempts),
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

  const onlyLlReady = query.llReady === "1" || query.llReady === "true";
  const items = onlyLlReady ? allItems.filter((item) => item.readyForLlTest) : allItems;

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
        dateOfBirth: input.dateOfBirth ? new Date(`${input.dateOfBirth}T00:00:00.000Z`) : null,
        llrNumber: input.llrNumber ?? null,
        llrIssueDate: input.llrIssueDate ? new Date(input.llrIssueDate) : null,
        prefersWomanInstructor: input.prefersWomanInstructor,
        documentsComplete: false,
      },
      select: LEARNER_SELECT,
    });

    return serializeLearner(learner);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError("VALIDATION_FAILED", 400, getDuplicateContactMessage(error));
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
          signatureDataUrl: true,
          signedAt: true,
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
      documents: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          type: true,
          fileName: true,
          mimeType: true,
          createdAt: true,
        },
      },
      practiceAttempts: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          score: true,
          total: true,
          passed: true,
          createdAt: true,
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
    signatureDataUrl: enrollment.signatureDataUrl,
    signedAt: enrollment.signedAt ? enrollment.signedAt.toISOString() : null,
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
  const documentChecklist = computeDocumentChecklist(learner.documents, learner.enrollments);
  const documents = learner.documents.map((doc) => ({
    id: doc.id,
    type: doc.type,
    fileName: doc.fileName,
    mimeType: doc.mimeType,
    createdAt: doc.createdAt.toISOString(),
    url: `/api/learners/${learnerId}/documents/${doc.id}`,
  }));

  const practiceAttempts = learner.practiceAttempts.map((attempt) => ({
    id: attempt.id,
    score: attempt.score,
    total: attempt.total,
    passed: attempt.passed,
    createdAt: attempt.createdAt.toISOString(),
  }));

  const vehicleUsageCounts = new Map<string, number>();
  const completedLessons = learner.lessons.filter((lesson) => lesson.status === "COMPLETED");
  const usageSource = completedLessons.length > 0 ? completedLessons : learner.lessons;
  for (const lesson of usageSource) {
    vehicleUsageCounts.set(lesson.vehicleId, (vehicleUsageCounts.get(lesson.vehicleId) ?? 0) + 1);
  }
  let mostUsedVehicleId: string | null = null;
  let mostUsedCount = 0;
  for (const [vid, count] of vehicleUsageCounts.entries()) {
    if (count > mostUsedCount) {
      mostUsedCount = count;
      mostUsedVehicleId = vid;
    }
  }

  return {
    ...serializeLearner(learner),
    documentsComplete: documentChecklist.allComplete,
    documents,
    documentChecklist,
    practiceAttempts,
    readyForLlTest: computeReadyForLlTest(learner.practiceAttempts),
    mostUsedVehicleId,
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

      if (learner.status !== "PROSPECT") {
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

      let userId = learner.userId;
      let issuedTempPassword: string | null = null;
      if (!userId) {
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
        userId = user.id;
        issuedTempPassword = temporaryPassword;
      }

      const updated = await tx.learner.updateMany({
        where: { id: learner.id, status: "PROSPECT" },
        data: { status: "ACTIVE", userId },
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
          temporaryPassword: issuedTempPassword,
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
      throw new AppError("VALIDATION_FAILED", 400, getDuplicateContactMessage(error));
    }
    throw error;
  }
}

export async function updateLearner(
  learnerId: string,
  input: UpdateLearnerInput,
  session: Session
) {
  const existing = await prisma.learner.findUnique({
    where: { id: learnerId },
    select: { id: true, vehicleType: true },
  });
  if (!existing) {
    throw new AppError("NOT_FOUND", 404, "We could not find that learner.");
  }

  if (input.dateOfBirth) {
    const dobError = getDateOfBirthError(input.dateOfBirth, existing.vehicleType);
    if (dobError) {
      throw new AppError("VALIDATION_FAILED", 400, dobError);
    }
  }

  await prisma.learner.update({
    where: { id: learnerId },
    data: {
      ...(input.prefersWomanInstructor !== undefined
        ? { prefersWomanInstructor: input.prefersWomanInstructor }
        : {}),
      ...(input.pickupAddress !== undefined ? { pickupAddress: input.pickupAddress } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.dateOfBirth !== undefined
        ? { dateOfBirth: new Date(`${input.dateOfBirth}T00:00:00.000Z`) }
        : {}),
      ...(input.llrNumber !== undefined ? { llrNumber: input.llrNumber } : {}),
      ...(input.llrIssueDate !== undefined
        ? { llrIssueDate: input.llrIssueDate ? new Date(input.llrIssueDate) : null }
        : {}),
    },
  });

  return getLearnerById(learnerId, session);
}

export async function uploadLearnerDocuments(
  learnerId: string,
  input: UploadDocumentsInput,
  session: Session
) {
  if (session.role === "LEARNER" && (!session.learnerId || session.learnerId !== learnerId)) {
    throw new AppError("FORBIDDEN", 403, "You can only upload documents to your own profile.");
  }

  const existing = await prisma.learner.findUnique({
    where: { id: learnerId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError("NOT_FOUND", 404, "We could not find that learner.");
  }

  const uploads: Array<{
    type: DocumentType;
    fileName: string;
    mimeType: string;
    bytes: Buffer;
  }> = [];

  if (input.idProof) {
    uploads.push({
      type: "ID_PROOF",
      ...(await readValidatedDocumentBytes(input.idProof, "ID_PROOF", "ID proof")),
    });
  }
  if (input.addressProof) {
    uploads.push({
      type: "ADDRESS_PROOF",
      ...(await readValidatedDocumentBytes(input.addressProof, "ADDRESS_PROOF", "Address proof")),
    });
  }
  if (input.photo) {
    uploads.push({
      type: "PHOTO",
      ...(await readValidatedDocumentBytes(input.photo, "PHOTO", "Photo")),
    });
  }

  if (uploads.length === 0) {
    throw new AppError("VALIDATION_FAILED", 400, "Upload at least one document.");
  }

  await prisma.$transaction(async (tx) => {
    for (const upload of uploads) {
      await tx.learnerDocument.upsert({
        where: { learnerId_type: { learnerId, type: upload.type } },
        update: {
          fileName: upload.fileName,
          mimeType: upload.mimeType,
          bytes: upload.bytes,
          uploadedById: session.userId,
          createdAt: new Date(),
        },
        create: {
          learnerId,
          type: upload.type,
          fileName: upload.fileName,
          mimeType: upload.mimeType,
          bytes: upload.bytes,
          uploadedById: session.userId,
        },
      });
    }

    await syncLearnerDocumentsComplete(tx, learnerId);
  });

  return getLearnerById(learnerId, session);
}

export async function getLearnerDocumentFile(learnerId: string, docId: string, session: Session) {
  if (session.role === "LEARNER" && (!session.learnerId || session.learnerId !== learnerId)) {
    throw new AppError("FORBIDDEN", 403, "You can only view your own documents.");
  }

  const doc = await prisma.learnerDocument.findFirst({
    where: { id: docId, learnerId },
    select: {
      fileName: true,
      mimeType: true,
      bytes: true,
    },
  });

  if (!doc) {
    throw new AppError("NOT_FOUND", 404, "We could not find that document.");
  }

  return doc;
}

export async function signEnrollment(
  enrollmentId: string,
  input: SignEnrollmentInput,
  session: Session
) {
  const result = await prisma.$transaction(async (tx) => {
    const enrollment = await tx.enrollment.findUnique({
      where: { id: enrollmentId },
      select: { id: true, learnerId: true },
    });
    if (!enrollment) {
      throw new AppError("NOT_FOUND", 404, "We could not find that enrollment.");
    }
    if (
      session.role === "LEARNER" &&
      (!session.learnerId || session.learnerId !== enrollment.learnerId)
    ) {
      throw new AppError("FORBIDDEN", 403, "You can only sign your own enrollment.");
    }

    const signedAt = new Date();
    const updated = await tx.enrollment.update({
      where: { id: enrollmentId },
      data: {
        signatureDataUrl: input.signatureDataUrl,
        signedAt,
      },
      select: {
        id: true,
        learnerId: true,
        signatureDataUrl: true,
        signedAt: true,
      },
    });

    const documentsComplete = await syncLearnerDocumentsComplete(tx, enrollment.learnerId);

    return {
      enrollmentId: updated.id,
      learnerId: updated.learnerId,
      signatureDataUrl: updated.signatureDataUrl,
      signedAt: updated.signedAt ? updated.signedAt.toISOString() : null,
      documentsComplete,
    };
  });

  return result;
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
