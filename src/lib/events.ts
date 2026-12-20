import { EventEmitter } from "node:events";
import { IST_OFFSET_MS } from "@/lib/format";
import type { Session } from "@/lib/auth/session";

type LiveEventType =
  | "lesson.booked"
  | "lesson.moved"
  | "lesson.cancelled"
  | "lesson.completed"
  | "lesson.no_show"
  | "lesson.rolled_back"
  | "progress_note.added"
  | "vehicle.status_changed"
  | "licence_test.booked"
  | "licence_test.result"
  | "invoice.issued"
  | "payment.recorded"
  | "enquiry.created"
  | "learner.converted"
  | "user.created";

export type ClientLiveEvent = {
  type: LiveEventType;
  at: string;
  learnerId?: string;
  instructorId?: string;
  vehicleId?: string;
  invoiceId?: string;
  message: string;
};

export type LiveEvent = ClientLiveEvent & {
  previousInstructorId?: string;
  instructorIds?: string[];
  learnerIds?: string[];
};

const EVENT_CHANNEL = "clutch:live-event";
const IST_TIMEZONE = "Asia/Kolkata";
const DAY_MS = 24 * 60 * 60 * 1000;

const globalForEvents = globalThis as unknown as { clutchEventBus?: EventEmitter };

function getBus(): EventEmitter {
  if (!globalForEvents.clutchEventBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(0);
    globalForEvents.clutchEventBus = emitter;
  }
  return globalForEvents.clutchEventBus;
}

export function publish(event: LiveEvent): void {
  getBus().emit(EVENT_CHANNEL, event);
}

export function subscribe(listener: (event: LiveEvent) => void): () => void {
  const bus = getBus();
  bus.on(EVENT_CHANNEL, listener);
  return () => {
    bus.off(EVENT_CHANNEL, listener);
  };
}

export function toClientLiveEvent(event: LiveEvent): ClientLiveEvent {
  return {
    type: event.type,
    at: event.at,
    ...(event.learnerId ? { learnerId: event.learnerId } : {}),
    ...(event.instructorId ? { instructorId: event.instructorId } : {}),
    ...(event.vehicleId ? { vehicleId: event.vehicleId } : {}),
    ...(event.invoiceId ? { invoiceId: event.invoiceId } : {}),
    message: event.message,
  };
}

export function canSessionReceiveEvent(event: LiveEvent, session: Session): boolean {
  if (event.type === "user.created") {
    return session.role === "OWNER";
  }

  if (event.type === "enquiry.created" || event.type === "learner.converted") {
    return session.role === "OWNER" || session.role === "STAFF";
  }

  if (session.role === "OWNER" || session.role === "STAFF") {
    return true;
  }

  if (session.role === "INSTRUCTOR") {
    if (!session.instructorId) return false;
    if (event.instructorId === session.instructorId) return true;
    if (event.previousInstructorId === session.instructorId) return true;
    if (
      event.type === "vehicle.status_changed" &&
      event.instructorIds?.includes(session.instructorId)
    ) {
      return true;
    }
    return false;
  }

  if (session.role === "LEARNER") {
    if (!session.learnerId) return false;
    if (event.learnerId === session.learnerId) return true;
    if (
      event.type === "vehicle.status_changed" &&
      event.learnerIds?.includes(session.learnerId)
    ) {
      return true;
    }
    return false;
  }

  return false;
}

export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || fullName;
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function toIstDayNumber(date: Date): number {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return Math.floor(
    Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) / DAY_MS
  );
}

function formatEventTimeIST(value: Date | string): string {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: IST_TIMEZONE,
  })
    .format(toDate(value))
    .replace(/[\s\u202f]+(am|pm)$/i, (_, period: string) => ` ${period.toUpperCase()}`);
}

export function formatEventDateShortIST(value: Date | string): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: IST_TIMEZONE,
  }).format(toDate(value));
}

export function formatEventWhenIST(value: Date | string): string {
  const date = toDate(value);
  const timeText = formatEventTimeIST(date);
  const dayDiff = toIstDayNumber(date) - toIstDayNumber(new Date());
  if (dayDiff === 0) return `${timeText} today`;
  if (dayDiff === 1) return `${timeText} tomorrow`;
  return `${timeText} on ${formatEventDateShortIST(date)}`;
}
