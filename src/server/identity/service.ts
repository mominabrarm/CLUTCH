import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import type { Session } from "@/lib/auth/session";
import type { ChangePasswordInput, CreateUserInput, LoginInput } from "@/server/identity/schemas";

const ALL_ROLES_USER_SELECT = {
  id: true,
  name: true,
  role: true,
  isActive: true,
  learner: { select: { id: true } },
  instructor: { select: { id: true } },
} as const;

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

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
    throw new AppError("UNAUTHENTICATED", 401, "Invalid credentials");
  }

  const isPasswordValid = await verifyPassword(input.password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError("UNAUTHENTICATED", 401, "Invalid credentials");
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
    throw new AppError("UNAUTHENTICATED", 401, "Authentication required");
  }

  return {
    id: user.id,
    name: user.name,
    role: user.role,
    ...(user.learner ? { learnerId: user.learner.id } : {}),
    ...(user.instructor ? { instructorId: user.instructor.id } : {}),
  };
}

export async function changePassword(input: ChangePasswordInput, session: Session): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, passwordHash: true, isActive: true },
  });

  if (!user || !user.isActive) {
    throw new AppError("UNAUTHENTICATED", 401, "Authentication required");
  }

  const isCurrentPasswordValid = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!isCurrentPasswordValid) {
    throw new AppError("UNAUTHENTICATED", 401, "Invalid credentials");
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
            "Gender and shift are required for instructors",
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
        "A user with this phone or email already exists",
      );
    }
    throw error;
  }
}
