"use client";

import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Toast } from "@/components/ui/toast";

export type LiveEventType =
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

export type LiveConnectionStatus = "live" | "reconnecting";

type LiveToastVariant = "error" | "info" | "success";

type LiveToastItem = {
  id: number;
  message: string;
  variant: LiveToastVariant;
};

type LiveEventListener = (event: ClientLiveEvent) => void;

type LiveEventsContextValue = {
  status: LiveConnectionStatus;
  subscribe: (listener: LiveEventListener) => () => void;
  showToast: (message: string, variant?: LiveToastVariant) => void;
};

const TOAST_TTL_MS = 5_000;
const MAX_TOASTS = 3;
const FOCUS_DEBOUNCE_MS = 250;

const KNOWN_EVENT_TYPES = new Set<LiveEventType>([
  "lesson.booked",
  "lesson.moved",
  "lesson.cancelled",
  "lesson.completed",
  "lesson.no_show",
  "lesson.rolled_back",
  "progress_note.added",
  "vehicle.status_changed",
  "licence_test.booked",
  "licence_test.result",
  "invoice.issued",
  "payment.recorded",
  "enquiry.created",
  "learner.converted",
  "user.created",
]);

function parseLiveEvent(raw: string): ClientLiveEvent | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.type !== "string" || !KNOWN_EVENT_TYPES.has(record.type as LiveEventType)) {
      return null;
    }
    if (typeof record.at !== "string" || typeof record.message !== "string") {
      return null;
    }
    return {
      type: record.type as LiveEventType,
      at: record.at,
      message: record.message,
      ...(typeof record.learnerId === "string" ? { learnerId: record.learnerId } : {}),
      ...(typeof record.instructorId === "string" ? { instructorId: record.instructorId } : {}),
      ...(typeof record.vehicleId === "string" ? { vehicleId: record.vehicleId } : {}),
      ...(typeof record.invoiceId === "string" ? { invoiceId: record.invoiceId } : {}),
    };
  } catch {
    return null;
  }
}

const LiveEventsContext = createContext<LiveEventsContextValue>({
  status: "reconnecting",
  subscribe: () => () => {},
  showToast: () => {},
});

export function LiveEventsProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<LiveConnectionStatus>("reconnecting");
  const [toasts, setToasts] = useState<LiveToastItem[]>([]);
  const listenersRef = useRef<Set<LiveEventListener>>(new Set());
  const nextToastIdRef = useRef(1);
  const timersRef = useRef<Map<number, number>>(new Map());

  const dismissToast = useCallback((id: number) => {
    const timerId = timersRef.current.get(id);
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
      timersRef.current.delete(id);
    }
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, variant: LiveToastVariant = "info") => {
      const id = nextToastIdRef.current++;
      setToasts((current) => [...current.slice(-(MAX_TOASTS - 1)), { id, message, variant }]);
      const timerId = window.setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((current) => current.filter((item) => item.id !== id));
      }, TOAST_TTL_MS);
      timersRef.current.set(id, timerId);
    },
    []
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  useEffect(() => {
    let isDisposed = false;
    let source: EventSource | null = null;

    const connect = () => {
      if (isDisposed) return;
      source?.close();
      const next = new EventSource("/api/events");
      source = next;

      next.onopen = () => {
        if (!isDisposed) setStatus("live");
      };

      next.onerror = () => {
        if (!isDisposed) setStatus("reconnecting");
      };

      next.onmessage = (messageEvent) => {
        const parsed = parseLiveEvent(String(messageEvent.data ?? ""));
        if (!parsed) return;
        listenersRef.current.forEach((listener) => {
          listener(parsed);
        });
      };
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "hidden") return;
      if (!source || source.readyState === EventSource.CLOSED) {
        connect();
      }
    };

    connect();
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      isDisposed = true;
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      source?.close();
      source = null;
    };
  }, []);

  const subscribe = useCallback((listener: LiveEventListener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const value = useMemo<LiveEventsContextValue>(
    () => ({ status, subscribe, showToast }),
    [showToast, status, subscribe]
  );

  const toastStack =
    toasts.length > 0
      ? createElement(
          "div",
          {
            "aria-label": "Live notifications",
            className:
              "pointer-events-none fixed inset-x-4 bottom-20 z-50 flex flex-col gap-2 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-96 md:bottom-5",
          },
          toasts.map((toast) =>
            createElement(
              "div",
              { className: "pointer-events-auto shadow-lg", key: toast.id },
              createElement(Toast, {
                message: toast.message,
                onDismiss: () => dismissToast(toast.id),
                variant: toast.variant,
              })
            )
          )
        )
      : null;

  return createElement(LiveEventsContext.Provider, { value }, children, toastStack);
}

export function useLiveEventStatus(): LiveConnectionStatus {
  return useContext(LiveEventsContext).status;
}

export function useLiveToast(): (message: string, variant?: LiveToastVariant) => void {
  return useContext(LiveEventsContext).showToast;
}

export function useLiveEvents(
  types: readonly LiveEventType[] | "*",
  onEvent: (event: ClientLiveEvent) => void,
  onFocus?: () => void
): void {
  const { subscribe } = useContext(LiveEventsContext);
  const onEventRef = useRef(onEvent);
  const onFocusRef = useRef(onFocus);
  const typesKey = types === "*" ? "*" : types.join(",");

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    onFocusRef.current = onFocus;
  }, [onFocus]);

  useEffect(() => {
    const allowed = typesKey === "*" ? null : new Set(typesKey.split(",") as LiveEventType[]);
    return subscribe((event) => {
      if (allowed && !allowed.has(event.type)) return;
      onEventRef.current(event);
    });
  }, [subscribe, typesKey]);

  useEffect(() => {
    let lastFocusAt = 0;

    const triggerFocus = () => {
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - lastFocusAt < FOCUS_DEBOUNCE_MS) return;
      lastFocusAt = now;
      onFocusRef.current?.();
    };

    window.addEventListener("focus", triggerFocus);
    document.addEventListener("visibilitychange", triggerFocus);

    return () => {
      window.removeEventListener("focus", triggerFocus);
      document.removeEventListener("visibilitychange", triggerFocus);
    };
  }, []);
}
