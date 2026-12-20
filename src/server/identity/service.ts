import { prisma } from "@/lib/db";
import { AppError, getDuplicateContactMessage, isUniqueConstraintError } from "@/lib/errors";
import { firstName, publish } from "@/lib/events";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { getDateOfBirthError, type SignupInput } from "@/lib/validation";
import { getSchoolScheduleSettings, validateInstructorWorkHours } from "@/server/catalog/service";
import type { Session } from "@/lib/auth/session";
import type {
  ChangePasswordInput,
  CreateUserInput,
  LoginInput,
  SetupSchoolInput,
} from "@/server/identity/schemas";

const SETUP_ADVISORY_LOCK_KEY = 7249103;
const DEFAULT_SCHOOL_PROFILE_ID = "school-profile-default";

const ALL_ROLES_USER_SELECT = {
  id: true,
  name: true,
  role: true,
  isActive: true,
  mustChangePassword: true,
  learner: { select: { id: true } },
  instructor: { select: { id: true } },
} as const;

export async function loginUser(input: LoginInput) {
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ phone: input.identifier }, { email: input.identifier.toLowerCase() }],
    },
    select: {
      id: true,
      name: true,
      role: true,
      passwordHash: true,
      isActive: true,
      mustChangePassword: true,
      learner: { select: { id: true } },
      instructor: { select: { id: true } },
    },
  });

  if (!user || !user.isActive) {
    throw new AppError(
      "UNAUTHENTICATED",
      401,
      "The phone/email or password is incorrect. Please try again."
    );
  }

  const isPasswordValid = await verifyPassword(input.password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError(
      "UNAUTHENTICATED",
      401,
      "The phone/email or password is incorrect. Please try again."
    );
  }

  const session: Session = {
    userId: user.id,
    role: user.role,
    ...(user.learner ? { learnerId: user.learner.id } : {}),
    ...(user.instructor ? { instructorId: user.instructor.id } : {}),
  };

  return {
    session,
    user: {
      id: user.id,
      name: user.name,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
    },
  };
}

export async function getCurrentUser(session: Session) {
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: ALL_ROLES_USER_SELECT,
  });

  if (!user || !user.isActive) {
    throw new AppError("UNAUTHENTICATED", 401, "Please sign in to continue.");
  }

  return {
    id: user.id,
    name: user.name,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
    ...(user.learner ? { learnerId: user.learner.id } : {}),
    ...(user.instructor ? { instructorId: user.instructor.id } : {}),
  };
}

export async function getSetupStatus(): Promise<{ needsSetup: boolean }> {
  const owner = await prisma.user.findFirst({
    where: { role: "OWNER" },
    select: { id: true },
  });
  return { needsSetup: owner === null };
}

export async function setupSchool(input: SetupSchoolInput) {
  const passwordHash = await hashPassword(input.password);
  const normalizedEmail = input.email ? input.email.toLowerCase() : null;
  const normalizedGstin = input.gstin ? input.gstin.toUpperCase() : null;

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${SETUP_ADVISORY_LOCK_KEY})`;

      const existingOwner = await tx.user.findFirst({
        where: { role: "OWNER" },
        select: { id: true },
      });

      if (existingOwner) {
        throw new AppError(
          "ILLEGAL_TRANSITION",
          409,
          "This school is already set up. Please sign in."
        );
      }

      const existingProfile = await tx.schoolProfile.findFirst({
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });

      const schoolData = {
        name: input.schoolName,
        address: input.schoolAddress,
        phone: input.schoolPhone,
        email: normalizedEmail,
        gstin: normalizedGstin,
        openTime: "06:00",
        closeTime: "20:00",
        slotStepMinutes: 15,
      };

      const school = existingProfile
        ? await tx.schoolProfile.update({
            where: { id: existingProfile.id },
            data: schoolData,
            select: {
              id: true,
              name: true,
              address: true,
              phone: true,
              email: true,
              gstin: true,
              openTime: true,
              closeTime: true,
              slotStepMinutes: true,
            },
          })
        : await tx.schoolProfile.create({
            data: { id: DEFAULT_SCHOOL_PROFILE_ID, ...schoolData },
            select: {
              id: true,
              name: true,
              address: true,
              phone: true,
              email: true,
              gstin: true,
              openTime: true,
              closeTime: true,
              slotStepMinutes: true,
            },
          });

      const user = await tx.user.create({
        data: {
          name: input.name,
          phone: input.phone,
          email: normalizedEmail,
          role: "OWNER",
          passwordHash,
          isActive: true,
          mustChangePassword: false,
        },
        select: {
          id: true,
          name: true,
          role: true,
          mustChangePassword: true,
        },
      });

      const session: Session = {
        userId: user.id,
        role: user.role,
      };

      return { session, user, school };
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError("VALIDATION_FAILED", 400, getDuplicateContactMessage(error));
    }
    throw error;
  }
}

export async function changePassword(input: ChangePasswordInput, session: Session): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, passwordHash: true, isActive: true },
  });

  if (!user || !user.isActive) {
    throw new AppError("UNAUTHENTICATED", 401, "Please sign in to continue.");
  }

  const isCurrentPasswordValid = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!isCurrentPasswordValid) {
    throw new AppError(
      "UNAUTHENTICATED",
      401,
      "Your current password is incorrect. Please try again."
    );
  }

  const nextPasswordHash = await hashPassword(input.newPassword);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: nextPasswordHash,
      mustChangePassword: false,
    },
  });
}

export async function createUser(input: CreateUserInput) {
  const passwordHash = await hashPassword(input.password);
  const normalizedEmail = input.email ? input.email.toLowerCase() : null;

  try {
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: input.name,
          phone: input.phone,
          email: normalizedEmail,
          role: input.role,
          passwordHash,
          isActive: true,
          mustChangePassword: true,
        },
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          role: true,
          isActive: true,
          mustChangePassword: true,
        },
      });

      if (input.role === "INSTRUCTOR") {
        if (!input.gender || !input.workStart || !input.workEnd) {
          throw new AppError(
            "VALIDATION_FAILED",
            400,
            "Choose a gender and work hours before adding an instructor."
          );
        }

        const schedule = await getSchoolScheduleSettings(tx);
        validateInstructorWorkHours(input.workStart, input.workEnd, schedule);

        const instructor = await tx.instructor.create({
          data: {
            userId: user.id,
            name: input.name,
            gender: input.gender,
            workStart: input.workStart,
            workEnd: input.workEnd,
            status: "ACTIVE",
          },
          select: {
            id: true,
            gender: true,
            workStart: true,
            workEnd: true,
            status: true,
          },
        });

        return { ...user, instructor };
      }

      return user;
    });

    publish({
      type: "user.created",
      at: new Date().toISOString(),
      instructorId: "instructor" in created ? created.instructor.id : undefined,
      message: `New ${created.role === "INSTRUCTOR" ? "instructor" : "staff"} account added for ${firstName(created.name)}.`,
    });

    return created;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError("VALIDATION_FAILED", 400, getDuplicateContactMessage(error));
    }
    throw error;
  }
}

export async function signupLearner(input: SignupInput) {
  const dobError = getDateOfBirthError(input.dateOfBirth, input.vehicleType);
  if (dobError) {
    throw new AppError("VALIDATION_FAILED", 400, dobError);
  }

  const passwordHash = await hashPassword(input.password);
  const normalizedEmail = input.email ? input.email.toLowerCase() : null;

  try {
    const created = await prisma.$transaction(async (tx) => {
      const course = await tx.course.findUnique({
        where: { id: input.preferredCourseId },
        select: { id: true, vehicleType: true },
      });
      if (!course) {
        throw new AppError("VALIDATION_FAILED", 400, "Choose a valid course.");
      }
      if (course.vehicleType !== input.vehicleType) {
        throw new AppError(
          "VALIDATION_FAILED",
          400,
          "Selected course does not match the chosen vehicle type."
        );
      }

      const user = await tx.user.create({
        data: {
          name: input.name,
          phone: input.phone,
          email: normalizedEmail,
          role: "LEARNER",
          passwordHash,
          isActive: true,
          mustChangePassword: false,
        },
        select: {
          id: true,
          name: true,
          role: true,
          mustChangePassword: true,
        },
      });

      const learner = await tx.learner.create({
        data: {
          userId: user.id,
          status: "PROSPECT",
          name: input.name,
          phone: input.phone,
          dateOfBirth: new Date(`${input.dateOfBirth}T00:00:00.000Z`),
          pickupAddress: input.pickupAddress,
          vehicleType: input.vehicleType,
          preferredCourseId: course.id,
          prefersWomanInstructor: false,
          documentsComplete: false,
        },
        select: { id: true },
      });

      const enquiry = await tx.enquiry.create({
        data: {
          learnerId: learner.id,
          source: "WEBSITE",
          status: "NEW",
          lostReason: null,
        },
        select: { id: true },
      });

      return {
        session: {
          userId: user.id,
          role: user.role,
          learnerId: learner.id,
        } satisfies Session,
        user,
        learnerId: learner.id,
        enquiryId: enquiry.id,
      };
    });

    publish({
      type: "enquiry.created",
      at: new Date().toISOString(),
      learnerId: created.learnerId,
      message: `New website sign-up from ${firstName(created.user.name)}.`,
    });

    return {
      ...created,
      message: "Welcome to FirstGear! The front desk will call you to confirm your course.",
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError("VALIDATION_FAILED", 400, getDuplicateContactMessage(error));
    }
    throw error;
  }
}

export async function listUsers() {
  const users = await prisma.user.findMany({
    orderBy: [{ createdAt: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  return {
    items: users.map((user) => ({
      id: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
    })),
  };
}
