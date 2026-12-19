import bcrypt from "bcryptjs";
import { Course, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type {
  CreateCourseInput,
  CreateInstructorInput,
  UpdateCourseInput,
  UpdateInstructorInput,
} from "@/server/catalog/schemas";

export type CourseDto = {
  id: string;
  name: string;
  vehicleType: string;
  price: string;
  lessonCount: number;
  lessonMinutes: number;
  extraLessonPrice: string;
  includesLicenceService: boolean;
  createdAt: string;
  updatedAt: string;
};

export type InstructorDto = {
  id: string;
  userId: string;
  name: string;
  phone: string;
  email: string | null;
  gender: string;
  shift: string;
  status: string;
  createdAt: string;
  updatedAt: string;
};

type InstructorWithUser = Prisma.InstructorGetPayload<{
  include: { user: { select: { phone: true; email: true } } };
}>;

function toCourseDto(course: Course): CourseDto {
  return {
    id: course.id,
    name: course.name,
    vehicleType: course.vehicleType,
    price: course.price.toFixed(2),
    lessonCount: course.lessonCount,
    lessonMinutes: course.lessonMinutes,
    extraLessonPrice: course.extraLessonPrice.toFixed(2),
    includesLicenceService: course.includesLicenceService,
    createdAt: course.createdAt.toISOString(),
    updatedAt: course.updatedAt.toISOString(),
  };
}

function toInstructorDto(instructor: InstructorWithUser): InstructorDto {
  return {
    id: instructor.id,
    userId: instructor.userId,
    name: instructor.name,
    phone: instructor.user.phone,
    email: instructor.user.email,
    gender: instructor.gender,
    shift: instructor.shift,
    status: instructor.status,
    createdAt: instructor.createdAt.toISOString(),
    updatedAt: instructor.updatedAt.toISOString(),
  };
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function listCourses(): Promise<{ items: CourseDto[] }> {
  const courses = await prisma.course.findMany({
    orderBy: [{ createdAt: "asc" }, { name: "asc" }],
  });
  return { items: courses.map(toCourseDto) };
}

export async function createCourse(input: CreateCourseInput): Promise<CourseDto> {
  try {
    const course = await prisma.course.create({
      data: {
        name: input.name,
        vehicleType: input.vehicleType,
        price: new Prisma.Decimal(input.price),
        lessonCount: input.lessonCount,
        lessonMinutes: input.lessonMinutes,
        extraLessonPrice: new Prisma.Decimal(input.extraLessonPrice),
        includesLicenceService: input.includesLicenceService ?? false,
      },
    });
    return toCourseDto(course);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("VALIDATION_FAILED", 400, "Course name already exists");
    }
    throw error;
  }
}

export async function updateCourse(courseId: string, input: UpdateCourseInput): Promise<CourseDto> {
  const existing = await prisma.course.findUnique({ where: { id: courseId } });
  if (!existing) {
    throw new AppError("NOT_FOUND", 404, "Course not found");
  }

  try {
    const updated = await prisma.course.update({
      where: { id: courseId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.vehicleType !== undefined ? { vehicleType: input.vehicleType } : {}),
        ...(input.price !== undefined ? { price: new Prisma.Decimal(input.price) } : {}),
        ...(input.lessonCount !== undefined ? { lessonCount: input.lessonCount } : {}),
        ...(input.lessonMinutes !== undefined ? { lessonMinutes: input.lessonMinutes } : {}),
        ...(input.extraLessonPrice !== undefined
          ? { extraLessonPrice: new Prisma.Decimal(input.extraLessonPrice) }
          : {}),
        ...(input.includesLicenceService !== undefined
          ? { includesLicenceService: input.includesLicenceService }
          : {}),
      },
    });
    return toCourseDto(updated);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("VALIDATION_FAILED", 400, "Course name already exists");
    }
    throw error;
  }
}

export async function listInstructors(): Promise<{ items: InstructorDto[] }> {
  const instructors = await prisma.instructor.findMany({
    include: { user: { select: { phone: true, email: true } } },
    orderBy: [{ name: "asc" }],
  });
  return { items: instructors.map(toInstructorDto) };
}

export async function createInstructor(input: CreateInstructorInput): Promise<InstructorDto> {
  try {
    const created = await prisma.$transaction(async (tx) => {
      if ("userId" in input) {
        const user = await tx.user.findUnique({
          where: { id: input.userId },
          include: { instructor: true },
        });
        if (!user) {
          throw new AppError("NOT_FOUND", 404, "User not found");
        }
        if (user.role !== "INSTRUCTOR") {
          throw new AppError("VALIDATION_FAILED", 422, "User must have INSTRUCTOR role");
        }
        if (user.instructor) {
          throw new AppError("VALIDATION_FAILED", 400, "Instructor profile already exists");
        }
        return tx.instructor.create({
          data: {
            userId: user.id,
            name: input.name ?? user.name,
            gender: input.gender,
            shift: input.shift,
            status: input.status ?? "ACTIVE",
          },
          include: { user: { select: { phone: true, email: true } } },
        });
      }

      const passwordHash = await bcrypt.hash(input.password, 10);
      const user = await tx.user.create({
        data: {
          name: input.name,
          phone: input.phone,
          email: input.email ?? null,
          passwordHash,
          role: "INSTRUCTOR",
          mustChangePassword: true,
        },
      });
      return tx.instructor.create({
        data: {
          userId: user.id,
          name: input.name,
          gender: input.gender,
          shift: input.shift,
          status: input.status ?? "ACTIVE",
        },
        include: { user: { select: { phone: true, email: true } } },
      });
    });

    return toInstructorDto(created);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("VALIDATION_FAILED", 400, "Phone or email already exists");
    }
    throw error;
  }
}

export async function updateInstructor(
  instructorId: string,
  input: UpdateInstructorInput
): Promise<InstructorDto> {
  const existing = await prisma.instructor.findUnique({ where: { id: instructorId } });
  if (!existing) {
    throw new AppError("NOT_FOUND", 404, "Instructor not found");
  }

  const updated = await prisma.instructor.update({
    where: { id: instructorId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.gender !== undefined ? { gender: input.gender } : {}),
      ...(input.shift !== undefined ? { shift: input.shift } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
    },
    include: { user: { select: { phone: true, email: true } } },
  });

  return toInstructorDto(updated);
}
