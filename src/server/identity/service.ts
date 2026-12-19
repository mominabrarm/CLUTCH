import { prisma } from "@/lib/db";
import { AppError, isUniqueConstraintError } from "@/lib/errors";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import type { Session } from "@/lib/auth/session";
import type { ChangePasswordInput, CreateUserInput, LoginInput } from "@/server/identity/schemas";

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
    return await prisma.$transaction(async (tx) => {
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
        if (!input.gender || !input.shift) {
          throw new AppError(
            "VALIDATION_FAILED",
            400,
            "Choose a gender and shift before adding an instructor."
          );
        }

        const instructor = await tx.instructor.create({
          data: {
            userId: user.id,
            name: input.name,
            gender: input.gender,
            shift: input.shift,
            status: "ACTIVE",
          },
          select: {
            id: true,
            gender: true,
            shift: true,
            status: true,
          },
        });

        return { ...user, instructor };
      }

      return user;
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
