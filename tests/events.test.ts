import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "@/lib/auth/password";
import { prisma } from "@/lib/db";
import {
  apiRequest,
  daysAgoUtc,
  daysFromNowUtc,
  istDateAt,
  loginAs,
  readErrorBody,
} from "./helpers";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000";
const OWNER_IDENTIFIER = process.env.TEST_OWNER_IDENTIFIER ?? "9820000001";
const OWNER_PASSWORD = process.env.TEST_OWNER_PASSWORD ?? "Clutch@123";
const TEST_PASSWORD = "TestEvent@123";

type SseEvent = {
  type: string;
  at: string;
  learnerId?: string;
  instructorId?: string;
  vehicleId?: string;
  invoiceId?: string;
  message: string;
};

type SseStreamClient = {
  events: SseEvent[];
  waitForEvent: (predicate: (event: SseEvent) => boolean, timeoutMs?: number) => Promise<SseEvent>;
  waitForQuiet: (durationMs: number) => Promise<void>;
  close: () => Promise<void>;
};

async function openSseStream(cookie: string): Promise<SseStreamClient> {
  const controller = new AbortController();
  const response = await fetch(`${BASE_URL}/api/events`, {
    headers: { cookie, accept: "text/event-stream" },
    signal: controller.signal,
  });

  if (response.status !== 200 || !response.body) {
    throw new Error(`Expected 200 SSE stream, got status ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const events: SseEvent[] = [];
  const waiters: Array<{
    predicate: (event: SseEvent) => boolean;
    resolve: (event: SseEvent) => void;
    reject: (err: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }> = [];

  let buffer = "";
  let markConnected: () => void = () => {};
  const connectedPromise = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("Timed out waiting for SSE connected comment"));
    }, 2000);
    markConnected = () => {
      clearTimeout(timer);
      resolve();
    };
  });

  const pump = (async () => {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let boundary = buffer.indexOf("\n\n");
        while (boundary !== -1) {
          const block = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          markConnected();
          markConnected = () => {};

          for (const line of block.split("\n")) {
            if (!line.startsWith("data:")) continue;
            const raw = line.slice(5).trim();
            if (!raw) continue;
            const parsed = JSON.parse(raw) as SseEvent;
            events.push(parsed);

            for (let i = waiters.length - 1; i >= 0; i -= 1) {
              const waiter = waiters[i];
              if (waiter.predicate(parsed)) {
                clearTimeout(waiter.timer);
                waiters.splice(i, 1);
                waiter.resolve(parsed);
              }
            }
          }

          boundary = buffer.indexOf("\n\n");
        }
      }
    } catch {
      // Aborted on close.
    }
  })();

  await connectedPromise;

  const waitForEvent = (
    predicate: (event: SseEvent) => boolean,
    timeoutMs = 2000
  ): Promise<SseEvent> => {
    const existing = events.find(predicate);
    if (existing) {
      return Promise.resolve(existing);
    }
    return new Promise<SseEvent>((resolve, reject) => {
      const timer = setTimeout(() => {
        const index = waiters.findIndex((item) => item.resolve === resolve);
        if (index !== -1) waiters.splice(index, 1);
        reject(new Error(`Timed out after ${timeoutMs}ms waiting for matching SSE event`));
      }, timeoutMs);
      waiters.push({ predicate, resolve, reject, timer });
    });
  };

  const waitForQuiet = (durationMs: number): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve, durationMs));

  const close = async (): Promise<void> => {
    for (const waiter of waiters.splice(0, waiters.length)) {
      clearTimeout(waiter.timer);
    }
    controller.abort();
    await reader.cancel().catch(() => {});
    await pump.catch(() => {});
  };

  return { events, waitForEvent, waitForQuiet, close };
}

type EventsFixtures = {
  ownerCookie: string;
  instructorCookie: string;
  learnerACookie: string;
  instructorId: string;
  vehicleId: string;
  courseId: string;
  learnerAId: string;
  learnerBId: string;
  enrollmentAId: string;
  enrollmentBId: string;
  userIds: string[];
};

let fx: EventsFixtures;

beforeAll(async () => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  const passwordHash = await hashPassword(TEST_PASSWORD);
  const randPhone = (prefix: string) =>
    `${prefix}${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;

  const instructorPhone = randPhone("93");
  const learnerAPhone = randPhone("94");
  const learnerBPhone = randPhone("95");

  const instructorUser = await prisma.user.create({
    data: {
      name: "Meera EventTest",
      phone: instructorPhone,
      email: `sse-inst-${suffix}@test.local`,
      passwordHash,
      role: "INSTRUCTOR",
      mustChangePassword: false,
    },
  });
  const instructor = await prisma.instructor.create({
    data: {
      userId: instructorUser.id,
      name: instructorUser.name,
      gender: "FEMALE",
      workStart: "06:00",
      workEnd: "13:00",
      status: "ACTIVE",
    },
  });
  const vehicle = await prisma.vehicle.create({
    data: {
      registration: `MH12SSE${Math.floor(Math.random() * 9000 + 1000)}`,
      type: "CAR",
      isDualControl: true,
      insuranceDueOn: daysFromNowUtc(90),
      serviceDueOn: daysFromNowUtc(90),
      status: "AVAILABLE",
    },
  });
  const course = await prisma.course.create({
    data: {
      name: `SSE Course ${suffix}`,
      vehicleType: "CAR",
      price: "6500.00",
      lessonCount: 20,
      lessonMinutes: 45,
      extraLessonPrice: "450.00",
      includesLicenceService: true,
    },
  });

  const learnerAUser = await prisma.user.create({
    data: {
      name: "Aarav EventTest",
      phone: learnerAPhone,
      email: `sse-la-${suffix}@test.local`,
      passwordHash,
      role: "LEARNER",
      mustChangePassword: false,
    },
  });
  const learnerA = await prisma.learner.create({
    data: {
      userId: learnerAUser.id,
      name: learnerAUser.name,
      phone: learnerAPhone,
      status: "ACTIVE",
      vehicleType: "CAR",
      llrIssueDate: daysAgoUtc(45),
    },
  });
  const enrollmentA = await prisma.enrollment.create({
    data: {
      learnerId: learnerA.id,
      courseId: course.id,
      lessonsRemaining: 20,
      status: "ACTIVE",
    },
  });

  const learnerBUser = await prisma.user.create({
    data: {
      name: "Diya EventTest",
      phone: learnerBPhone,
      email: `sse-lb-${suffix}@test.local`,
      passwordHash,
      role: "LEARNER",
      mustChangePassword: false,
    },
  });
  const learnerB = await prisma.learner.create({
    data: {
      userId: learnerBUser.id,
      name: learnerBUser.name,
      phone: learnerBPhone,
      status: "ACTIVE",
      vehicleType: "CAR",
      llrIssueDate: daysAgoUtc(45),
    },
  });
  const enrollmentB = await prisma.enrollment.create({
    data: {
      learnerId: learnerB.id,
      courseId: course.id,
      lessonsRemaining: 20,
      status: "ACTIVE",
    },
  });

  const [ownerCookie, instructorCookie, learnerACookie] = await Promise.all([
    loginAs(OWNER_IDENTIFIER, OWNER_PASSWORD),
    loginAs(instructorPhone, TEST_PASSWORD),
    loginAs(learnerAPhone, TEST_PASSWORD),
  ]);

  fx = {
    ownerCookie,
    instructorCookie,
    learnerACookie,
    instructorId: instructor.id,
    vehicleId: vehicle.id,
    courseId: course.id,
    learnerAId: learnerA.id,
    learnerBId: learnerB.id,
    enrollmentAId: enrollmentA.id,
    enrollmentBId: enrollmentB.id,
    userIds: [instructorUser.id, learnerAUser.id, learnerBUser.id],
  };
});

afterAll(async () => {
  if (fx) {
    await prisma.lesson.deleteMany({
      where: {
        OR: [
          { learnerId: fx.learnerAId },
          { learnerId: fx.learnerBId },
          { instructorId: fx.instructorId },
          { vehicleId: fx.vehicleId },
        ],
      },
    });
    await prisma.enrollment.deleteMany({
      where: { id: { in: [fx.enrollmentAId, fx.enrollmentBId] } },
    });
    await prisma.learner.deleteMany({
      where: { id: { in: [fx.learnerAId, fx.learnerBId] } },
    });
    await prisma.course.deleteMany({ where: { id: fx.courseId } });
    await prisma.vehicle.deleteMany({ where: { id: fx.vehicleId } });
    await prisma.instructor.deleteMany({ where: { id: fx.instructorId } });
    await prisma.user.deleteMany({ where: { id: { in: fx.userIds } } });
  }
  await prisma.$disconnect();
});

describe("live SSE events", () => {
  it("rejects unauthenticated requests to /api/events with 401", async () => {
    const response = await fetch(`${BASE_URL}/api/events`);
    expect(response.status).toBe(401);
  });

  it("delivers lesson.booked to the instructor within 2 seconds when a learner books", async () => {
    const stream = await openSseStream(fx.instructorCookie);
    try {
      const bookingRes = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: fx.learnerACookie,
        body: {
          learnerId: fx.learnerAId,
          instructorId: fx.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(25, 7, 30).toISOString(),
        },
      });
      expect(bookingRes.status).toBe(201);

      const event = await stream.waitForEvent(
        (item) => item.type === "lesson.booked" && item.learnerId === fx.learnerAId,
        2000
      );
      expect(event.instructorId).toBe(fx.instructorId);
      expect(event.learnerId).toBe(fx.learnerAId);
      expect(event.message).toContain("Aarav");
      expect(event.message).toContain("7:30 AM");
    } finally {
      await stream.close();
    }
  });

  it("delivers lesson.booked to the learner when the owner books for them", async () => {
    const stream = await openSseStream(fx.learnerACookie);
    try {
      const bookingRes = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: fx.ownerCookie,
        body: {
          learnerId: fx.learnerAId,
          instructorId: fx.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(25, 9, 0).toISOString(),
        },
      });
      expect(bookingRes.status).toBe(201);

      const event = await stream.waitForEvent(
        (item) => item.type === "lesson.booked" && item.learnerId === fx.learnerAId,
        2000
      );
      expect(event.instructorId).toBe(fx.instructorId);
      expect(event.message).toContain("Aarav");
      expect(event.message).toContain("9:00 AM");
    } finally {
      await stream.close();
    }
  });

  it("does not deliver events about another learner", async () => {
    const [ownerStream, learnerAStream] = await Promise.all([
      openSseStream(fx.ownerCookie),
      openSseStream(fx.learnerACookie),
    ]);
    try {
      const bookingRes = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: fx.ownerCookie,
        body: {
          learnerId: fx.learnerBId,
          instructorId: fx.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(25, 10, 30).toISOString(),
        },
      });
      expect(bookingRes.status).toBe(201);

      await ownerStream.waitForEvent(
        (item) => item.type === "lesson.booked" && item.learnerId === fx.learnerBId,
        2000
      );
      await learnerAStream.waitForQuiet(300);

      expect(learnerAStream.events.filter((item) => item.learnerId === fx.learnerBId)).toEqual([]);
      expect(learnerAStream.events).toEqual([]);
    } finally {
      await Promise.all([ownerStream.close(), learnerAStream.close()]);
    }
  });

  it("does not publish an event when a booking is refused for an overlap", async () => {
    const seedLessonRes = await apiRequest("/api/lessons", {
      method: "POST",
      cookie: fx.ownerCookie,
      body: {
        learnerId: fx.learnerAId,
        instructorId: fx.instructorId,
        vehicleId: fx.vehicleId,
        startsAt: istDateAt(25, 11, 30).toISOString(),
      },
    });
    expect(seedLessonRes.status).toBe(201);

    const [ownerStream, instructorStream] = await Promise.all([
      openSseStream(fx.ownerCookie),
      openSseStream(fx.instructorCookie),
    ]);
    try {
      const overlapRes = await apiRequest("/api/lessons", {
        method: "POST",
        cookie: fx.ownerCookie,
        body: {
          learnerId: fx.learnerBId,
          instructorId: fx.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(25, 11, 45).toISOString(),
        },
      });
      expect(overlapRes.status).toBe(409);
      expect(readErrorBody(overlapRes.body).code).toBe("LESSON_OVERLAP");

      await Promise.all([ownerStream.waitForQuiet(400), instructorStream.waitForQuiet(400)]);

      expect(
        ownerStream.events.filter(
          (item) => item.instructorId === fx.instructorId || item.vehicleId === fx.vehicleId
        )
      ).toEqual([]);
      expect(instructorStream.events).toEqual([]);
    } finally {
      await Promise.all([ownerStream.close(), instructorStream.close()]);
    }
  });
});
