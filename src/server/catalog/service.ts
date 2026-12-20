import { Course, Prisma, SchoolProfile } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type {
  CreateCourseInput,
  UpdateCourseInput,
  UpdateInstructorInput,
  UpdateSchoolProfileInput,
} from "@/server/catalog/schemas";

type CourseDto = {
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

type InstructorDto = {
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
      ...(input.gender !== undefined ? { gender: input.gender } : {}),
      ...(input.shift !== undefined ? { shift: input.shift } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
    },
    include: { user: { select: { phone: true, email: true } } },
  });

  return toInstructorDto(updated);
}

export type SchoolScheduleSettings = {
  openTime: string;
  closeTime: string;
  slotStepMinutes: number;
  morningShiftEnd: string;
};

type SchoolProfileDto = {
  id: string;
  name: string;
  address: string;
  phone: string;
  email: string | null;
  gstin: string | null;
  openTime: string;
  closeTime: string;
  slotStepMinutes: number;
  morningShiftEnd: string;
  createdAt: string;
  updatedAt: string;
};

const DEFAULT_SCHOOL_PROFILE_ID = "school-profile-default";

const DEFAULT_SCHOOL_SCHEDULE: SchoolScheduleSettings = {
  openTime: "06:00",
  closeTime: "20:00",
  slotStepMinutes: 15,
  morningShiftEnd: "13:00",
};

function toSchoolProfileDto(profile: SchoolProfile): SchoolProfileDto {
  return {
    id: profile.id,
    name: profile.name,
    address: profile.address,
    phone: profile.phone,
    email: profile.email,
    gstin: profile.gstin,
    openTime: profile.openTime,
    closeTime: profile.closeTime,
    slotStepMinutes: profile.slotStepMinutes,
    morningShiftEnd: profile.morningShiftEnd,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
  };
}

export async function getSchoolScheduleSettings(
  db: Prisma.TransactionClient | typeof prisma = prisma
): Promise<SchoolScheduleSettings> {
  const row = await db.schoolProfile.findFirst({
    orderBy: { createdAt: "asc" },
    select: {
      openTime: true,
      closeTime: true,
      slotStepMinutes: true,
      morningShiftEnd: true,
    },
  });

  return row ?? DEFAULT_SCHOOL_SCHEDULE;
}

export type PublicSchoolProfileDto = {
  name: string;
  address: string;
  phone: string;
};

export async function getPublicSchoolProfile(): Promise<PublicSchoolProfileDto> {
  const existing = await prisma.schoolProfile.findFirst({
    orderBy: { createdAt: "asc" },
    select: { name: true, address: true, phone: true },
  });
  return (
    existing ?? {
      name: "FirstGear Driving School",
      address: "Pune, Maharashtra",
      phone: "9820000001",
    }
  );
}

export async function getSchoolProfile(): Promise<SchoolProfileDto> {
  const existing = await prisma.schoolProfile.findFirst({
    orderBy: { createdAt: "asc" },
  });
  if (existing) {
    return toSchoolProfileDto(existing);
  }

  const now = new Date().toISOString();
  return {
    id: DEFAULT_SCHOOL_PROFILE_ID,
    name: "FirstGear Driving School",
    address: "Pune, Maharashtra",
    phone: "9820000001",
    email: null,
    gstin: null,
    openTime: DEFAULT_SCHOOL_SCHEDULE.openTime,
    closeTime: DEFAULT_SCHOOL_SCHEDULE.closeTime,
    slotStepMinutes: DEFAULT_SCHOOL_SCHEDULE.slotStepMinutes,
    morningShiftEnd: DEFAULT_SCHOOL_SCHEDULE.morningShiftEnd,
    createdAt: now,
    updatedAt: now,
  };
}

export async function updateSchoolProfile(
  input: UpdateSchoolProfileInput
): Promise<SchoolProfileDto> {
  const saved = await prisma.$transaction(async (tx) => {
    const existing = await tx.schoolProfile.findFirst({
      orderBy: { createdAt: "asc" },
    });

    const nextOpenTime = input.openTime ?? existing?.openTime ?? DEFAULT_SCHOOL_SCHEDULE.openTime;
    const nextCloseTime =
      input.closeTime ?? existing?.closeTime ?? DEFAULT_SCHOOL_SCHEDULE.closeTime;
    const nextMorningShiftEnd =
      input.morningShiftEnd ?? existing?.morningShiftEnd ?? DEFAULT_SCHOOL_SCHEDULE.morningShiftEnd;

    if (nextOpenTime >= nextCloseTime) {
      throw new AppError(
        "VALIDATION_FAILED",
        400,
        "Opening time must be earlier than closing time."
      );
    }

    if (nextMorningShiftEnd <= nextOpenTime || nextMorningShiftEnd >= nextCloseTime) {
      throw new AppError(
        "VALIDATION_FAILED",
        400,
        "Morning shift end must be between opening and closing times."
      );
    }

    const patchData = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(input.gstin !== undefined ? { gstin: input.gstin } : {}),
      ...(input.openTime !== undefined ? { openTime: input.openTime } : {}),
      ...(input.closeTime !== undefined ? { closeTime: input.closeTime } : {}),
      ...(input.slotStepMinutes !== undefined ? { slotStepMinutes: input.slotStepMinutes } : {}),
      ...(input.morningShiftEnd !== undefined ? { morningShiftEnd: input.morningShiftEnd } : {}),
    };

    if (existing) {
      return tx.schoolProfile.update({
        where: { id: existing.id },
        data: patchData,
      });
    }

    return tx.schoolProfile.upsert({
      where: { id: DEFAULT_SCHOOL_PROFILE_ID },
      update: patchData,
      create: {
        id: DEFAULT_SCHOOL_PROFILE_ID,
        ...patchData,
      },
    });
  });

  return toSchoolProfileDto(saved);
}
