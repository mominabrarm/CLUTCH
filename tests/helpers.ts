import { prisma } from "@/lib/db";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type ApiResponse = {
  status: number;
  body: Record<string, unknown>;
};

export function istDateAt(daysFromNow: number, hour: number, minute: number): Date {
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const utcMs =
    Date.UTC(
      nowIst.getUTCFullYear(),
      nowIst.getUTCMonth(),
      nowIst.getUTCDate() + daysFromNow,
      hour,
      minute,
      0,
      0
    ) - IST_OFFSET_MS;
  return new Date(utcMs);
}

export function daysAgoUtc(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

export function daysFromNowUtc(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

export async function apiRequest(
  path: string,
  options: { method?: string; cookie?: string; body?: Record<string, unknown> } = {}
): Promise<ApiResponse> {
  const headers: Record<string, string> = {};
  if (options.cookie) {
    headers.cookie = options.cookie;
  }
  if (options.body) {
    headers["content-type"] = "application/json";
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const text = await response.text();
  if (!text) {
    return { status: response.status, body: {} };
  }
  return {
    status: response.status,
    body: JSON.parse(text) as Record<string, unknown>,
  };
}

export async function loginAs(identifier: string, password: string): Promise<string> {
  const response = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ identifier, password }),
  });
  if (response.status !== 200) {
    throw new Error(`Login failed for ${identifier} with status ${response.status}`);
  }
  const setCookie = response.headers.get("set-cookie");
  if (!setCookie) {
    throw new Error(`Missing set-cookie header for ${identifier}`);
  }
  const cookiePair = setCookie.split(";")[0];
  if (!cookiePair) {
    throw new Error(`Malformed set-cookie header for ${identifier}`);
  }
  return cookiePair;
}

export function readErrorBody(body: Record<string, unknown>): {
  code?: string;
  message?: string;
  details?: Record<string, unknown>;
} {
  const raw = body.error;
  if (typeof raw !== "object" || raw === null) {
    return {};
  }
  const record = raw as Record<string, unknown>;
  const details =
    typeof record.details === "object" && record.details !== null
      ? (record.details as Record<string, unknown>)
      : undefined;
  return {
    code: typeof record.code === "string" ? record.code : undefined,
    message: typeof record.message === "string" ? record.message : undefined,
    details,
  };
}

export async function createIsolatedFixtures(prefix: string): Promise<{
  instructorId: string;
  vehicleId: string;
  learnerId: string;
  courseId: string;
  enrollmentId: string;
  cleanup: () => Promise<void>;
}> {
  const suffix = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  const user = await prisma.user.create({
    data: {
      name: `Test Instructor ${suffix}`,
      phone: `91${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`,
      email: `${suffix}@test.local`,
      passwordHash: "$2a$10$abcdefghijklmnopqrstuv",
      role: "INSTRUCTOR",
      mustChangePassword: false,
    },
  });
  const instructor = await prisma.instructor.create({
    data: {
      userId: user.id,
      name: user.name,
      gender: "FEMALE",
      shift: "MORNING",
      status: "ACTIVE",
    },
  });
  const vehicle = await prisma.vehicle.create({
    data: {
      registration: `MH12TST${Math.floor(Math.random() * 9000 + 1000)}`,
      type: "CAR",
      isDualControl: true,
      insuranceDueOn: daysFromNowUtc(90),
      serviceDueOn: daysFromNowUtc(90),
      status: "AVAILABLE",
    },
  });
  const course = await prisma.course.create({
    data: {
      name: `Test Course ${suffix}`,
      vehicleType: "CAR",
      price: "6500.00",
      lessonCount: 20,
      lessonMinutes: 45,
      extraLessonPrice: "450.00",
      includesLicenceService: true,
    },
  });
  const learner = await prisma.learner.create({
    data: {
      name: `Test Learner ${suffix}`,
      phone: `92${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`,
      status: "ACTIVE",
      vehicleType: "CAR",
      llrIssueDate: daysAgoUtc(45),
    },
  });
  const enrollment = await prisma.enrollment.create({
    data: {
      learnerId: learner.id,
      courseId: course.id,
      lessonsRemaining: 20,
      status: "ACTIVE",
    },
  });

  const cleanup = async (): Promise<void> => {
    await prisma.payment.deleteMany({
      where: { invoice: { enrollment: { learnerId: learner.id } } },
    });
    await prisma.invoiceLine.deleteMany({
      where: { invoice: { enrollment: { learnerId: learner.id } } },
    });
    await prisma.invoice.deleteMany({
      where: { enrollment: { learnerId: learner.id } },
    });
    await prisma.licenceTest.deleteMany({
      where: { learnerId: learner.id },
    });
    await prisma.shareLink.deleteMany({
      where: { learnerId: learner.id },
    });
    await prisma.enquiry.deleteMany({
      where: { learnerId: learner.id },
    });
    await prisma.vehicleCost.deleteMany({
      where: { vehicleId: vehicle.id },
    });
    await prisma.progressNote.deleteMany({
      where: { lesson: { learnerId: learner.id } },
    });
    await prisma.lesson.deleteMany({
      where: {
        OR: [
          { learnerId: learner.id },
          { instructorId: instructor.id },
          { vehicleId: vehicle.id },
        ],
      },
    });
    await prisma.enrollment.deleteMany({ where: { learnerId: learner.id } });
    await prisma.learner.deleteMany({ where: { id: learner.id } });
    await prisma.course.deleteMany({ where: { id: course.id } });
    await prisma.vehicle.deleteMany({ where: { id: vehicle.id } });
    await prisma.instructor.deleteMany({ where: { id: instructor.id } });
    await prisma.user.deleteMany({ where: { id: user.id } });
  };

  return {
    instructorId: instructor.id,
    vehicleId: vehicle.id,
    learnerId: learner.id,
    courseId: course.id,
    enrollmentId: enrollment.id,
    cleanup,
  };
}
