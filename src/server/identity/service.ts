import { prisma } from "@/lib/db";
import { AppError, isUniqueConstraintError } from "@/lib/errors";
import { firstName, publish } from "@/lib/events";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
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
      throw new AppError(
        "VALIDATION_FAILED",
        400,
        "Another account already uses this phone number or email address."
      );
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
      throw new AppError(
        "VALIDATION_FAILED",
        400,
        "Another account already uses this phone number or email address."
      );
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
