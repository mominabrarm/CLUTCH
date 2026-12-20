"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { z } from "zod";
import {
  cancelLesson,
  completeLesson,
  createProgressNote,
  getAuthMe,
  getLearners,
  getLessons,
  getPublicSchoolProfile,
  markLessonNoShow,
  moveLesson,
  reportVehicleBreakdown,
  rollbackLesson,
  type ApiError,
  type AuthSession,
  type Lesson,
  type OverlapSuggestion,
} from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Spinner } from "@/components/ui/spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { Toast } from "@/components/ui/toast";
import { useLiveEvents, useLiveToast, type LiveEventType } from "@/lib/use-live-events";
import {
  formatDateIST,
  formatDateInputIST,
  formatDateTimeIST,
  formatDateTimeInputIST,
  formatLessonProgressLabel,
  formatSchoolToastPrefix,
  formatTimeIST,
  formatVehicleLabel,
  getIstDayRange,
  toIstIsoFromDateTimeInput,
} from "@/lib/format";

import { buildLessonReminderWhatsAppUrl } from "@/lib/whatsapp";
import { lessonDurationSchema } from "@/lib/validation";

type BoardMode = "instructor" | "learner" | "staff";

const progressNoteSchema = z.object({
  lessonId: z.string().min(1),
  skills: z.array(z.string()).min(1, "Select at least one skill practised."),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().optional(),
});

const moveLessonSchema = z.object({
  startsAt: z.string().min(1, "Choose a new lesson time."),
});

const overlapDetailsSchema = z.object({
  resource: z.enum(["instructor", "vehicle", "learner"]),
  clashingLessonId: z.string().nullable(),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
});

const overlapSuggestionsSchema = z.array(
  z.object({
    startsAt: z.string().datetime({ offset: true }),
    instructorId: z.string(),
    instructorName: z.string(),
    vehicleId: z.string(),
    vehicleRegistration: z.string(),
    vehicleName: z.string().optional(),
    makeModel: z.string().nullable().optional(),
  })
);

export function parseOverlapSuggestions(apiError: ApiError["error"]): OverlapSuggestion[] {
  const parsed = overlapSuggestionsSchema.safeParse(apiError.details?.suggestions);
  if (!parsed.success) return [];
  return parsed.data.map((item) => ({
    ...item,
    vehicleName: item.vehicleName ?? item.vehicleRegistration,
    makeModel: item.makeModel ?? null,
  }));
}

export function validateDurationInput(value: string): { minutes?: number; error?: string } {
  const trimmed = value.trim();
  if (!trimmed) return { error: "Enter a lesson duration." };
  const parsed = Number(trimmed);
  const checked = lessonDurationSchema.safeParse(parsed);
  if (!checked.success) {
    return { error: checked.error.issues[0]?.message ?? "Enter a valid lesson duration." };
  }
  return { minutes: checked.data };
}

export function formatEndClockHHMM(startTime: string, durationMinutes: number): string | null {
  if (!/^\d{2}:\d{2}$/.test(startTime)) return null;
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) return null;
  const [hourStr, minStr] = startTime.split(":");
  const startTotal = Number(hourStr) * 60 + Number(minStr);
  const endTotal = (startTotal + durationMinutes) % (24 * 60);
  const endHour = String(Math.floor(endTotal / 60)).padStart(2, "0");
  const endMin = String(endTotal % 60).padStart(2, "0");
  return `${endHour}:${endMin}`;
}

export function getLessonDurationMinutes(lesson: Pick<Lesson, "startsAt" | "endsAt">): number {
  return Math.max(
    20,
    Math.round((new Date(lesson.endsAt).getTime() - new Date(lesson.startsAt).getTime()) / 60_000)
  );
}

const skillOptions = [
  "Clutch",
  "Brake",
  "Hill start",
  "Steering",
  "Gear shift",
  "Parking",
  "Reversing",
  "Traffic judgement",
];

function getOverlapResourceName(
  resource: "instructor" | "vehicle" | "learner",
  context: {
    instructorName?: string;
    vehicleName?: string;
    vehicleRegistration?: string;
    learnerName?: string;
  }
): string {
  if (resource === "instructor") return context.instructorName ?? "Instructor";
  if (resource === "vehicle")
    return context.vehicleName ?? context.vehicleRegistration ?? "Vehicle";
  return context.learnerName ?? "Learner";
}

export function renderOverlapErrorMessage(
  apiError: ApiError["error"],
  context: {
    instructorName?: string;
    vehicleName?: string;
    vehicleRegistration?: string;
    learnerName?: string;
  }
): ReactNode {
  if (apiError.code !== "LESSON_OVERLAP") return apiError.message;
  const details = overlapDetailsSchema.safeParse(apiError.details);
  if (!details.success) return apiError.message;
  const resourceName = getOverlapResourceName(details.data.resource, context);
  return (
    <span>
      <strong>{resourceName}</strong> ({details.data.resource}) already has a lesson from{" "}
      <strong className="tabular-nums">
        {formatDateTimeIST(details.data.startsAt)} – {formatTimeIST(details.data.endsAt)}
      </strong>
      .
    </span>
  );
}

function getHoursUntilStart(startsAt: string): number {
  return (new Date(startsAt).getTime() - Date.now()) / 3_600_000;
}

function formatRemainingDuration(hours: number): string {
  if (hours <= 0) return "already started";
  const totalMinutes = Math.round(hours * 60);
  const wholeHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (wholeHours === 0) return `${minutes} min`;
  return `${wholeHours}h ${minutes}m`;
}

type CancelLessonDialogProps = {
  error?: string | null;
  errorCode?: string;
  isLoading: boolean;
  lesson: Lesson | null;
  onCancel: () => void;
  onConfirm: () => void;
};

export function CancelLessonDialog({
  error,
  errorCode,
  isLoading,
  lesson,
  onCancel,
  onConfirm,
}: CancelLessonDialogProps) {
  if (!lesson) return null;
  const hoursUntilStart = getHoursUntilStart(lesson.startsAt);
  const isFreeCancel = lesson.isTrial || hoursUntilStart >= 3;

  return (
    <Modal isOpen={Boolean(lesson)} onClose={onCancel} title="Cancel this lesson?">
      <div className="space-y-4">
        {error ? (
          <ErrorBanner code={errorCode} message={error} title="Unable to cancel lesson" />
        ) : null}
        <p className="text-sm text-[#374151] tabular-nums">
          {formatDateTimeIST(lesson.startsAt)} · {lesson.learnerName} ·{" "}
          {formatVehicleLabel(lesson.vehicleName, lesson.makeModel)}
          <span className="block text-xs text-[#4B5563]">{lesson.vehicleRegistration}</span>
        </p>

        {lesson.isTrial ? (
          <div className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] p-3 text-sm text-[#374151]">
            This is a trial lesson with no course credit attached. Cancelling frees the slot for
            other learners.
          </div>
        ) : isFreeCancel ? (
          <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
            <p className="font-semibold">Free cancellation — lesson credit will be returned</p>
            <p className="mt-1">
              Starts in {formatRemainingDuration(hoursUntilStart)} (at least 3 hours before start).
              Cancelling frees the slot and restores the lesson credit.
            </p>
          </div>
        ) : (
          <div className="rounded-lg border border-red-200 border-l-4 border-l-red-600 bg-red-50 p-3 text-sm text-red-800">
            <p className="font-semibold">Late cancellation — lesson credit will be lost</p>
            <p className="mt-1">
              Less than 3 hours remain ({formatRemainingDuration(hoursUntilStart)} until start).
              Under the 3-hour rule, the credit stays used, and the slot is freed.
            </p>
          </div>
        )}

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Button onClick={onCancel} variant="secondary">
            Keep lesson
          </Button>
          <Button isLoading={isLoading} onClick={onConfirm} variant="danger">
            {isFreeCancel ? "Cancel lesson (free)" : "Cancel lesson (lose credit)"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

const LESSON_BOARD_EVENT_TYPES: readonly LiveEventType[] = [
  "lesson.booked",
  "lesson.moved",
  "lesson.cancelled",
  "lesson.completed",
  "lesson.no_show",
  "lesson.rolled_back",
  "vehicle.status_changed",
];

function formatBoardToastMessage(type: LiveEventType, message: string): string {
  if (type === "lesson.booked") return `New lesson: ${message}`;
  return message;
}

type RollbackLessonDialogProps = {
  error?: string | null;
  errorCode?: string;
  isLoading: boolean;
  lesson: Lesson | null;
  onCancel: () => void;
  onConfirm: () => void;
};

export function RollbackLessonDialog({
  error,
  errorCode,
  isLoading,
  lesson,
  onCancel,
  onConfirm,
}: RollbackLessonDialogProps) {
  if (!lesson) return null;
  const previousLabel = lesson.status === "COMPLETED" ? "Completed" : "No-show";

  return (
    <Modal isOpen={Boolean(lesson)} onClose={onCancel} title="Roll back this lesson?">
      <div className="space-y-4">
        {error ? (
          <ErrorBanner code={errorCode} message={error} title="Unable to roll back lesson" />
        ) : null}
        <p className="text-sm text-[#374151] tabular-nums">
          {formatDateTimeIST(lesson.startsAt)} · {lesson.learnerName} ·{" "}
          {formatVehicleLabel(lesson.vehicleName, lesson.makeModel)}
          <span className="block text-xs text-[#4B5563]">{lesson.vehicleRegistration}</span>
        </p>

        <div className="rounded-lg border border-[#F6CFC3] bg-[#FDF2EE] p-3 text-sm text-[#374151]">
          <p className="font-semibold text-[#111111]">
            Change status from {previousLabel} back to Scheduled
          </p>
          <p className="mt-1">
            {lesson.isTrial
              ? "You can mark the lesson Complete or No-show again afterward. This is a trial lesson with no course credit attached, and any progress note is kept."
              : lesson.isExtra
                ? "You can mark the lesson Complete or No-show again afterward. This is an extra lesson, and any progress note is kept."
                : "You can mark the lesson Complete or No-show again afterward. The lesson credit stays reserved, any progress note is kept, and if the course was marked done it reopens to Active."}
          </p>
        </div>

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Button onClick={onCancel} variant="secondary">
            Keep as {previousLabel.toLowerCase()}
          </Button>
          <Button isLoading={isLoading} onClick={onConfirm} variant="danger">
            Roll back to scheduled
          </Button>
        </div>
      </div>
    </Modal>
  );
}

type LessonBoardProps = {
  fromDate?: string;
  mode: BoardMode;
  onChanged?: () => void;
  toDate?: string;
};

export function LessonBoard({ fromDate, mode, onChanged, toDate }: LessonBoardProps) {
  const showToast = useLiveToast();
  const suppressLocalEventUntilRef = useRef(0);
  const schoolNameRef = useRef<string | undefined>(undefined);
  const [schoolName, setSchoolName] = useState<string | undefined>(undefined);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [learnerPhoneById, setLearnerPhoneById] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [busyLessonId, setBusyLessonId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState<ReactNode | null>(null);
  const [errorCode, setErrorCode] = useState<string | undefined>(undefined);
  const [success, setSuccess] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Lesson | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelErrorCode, setCancelErrorCode] = useState<string | undefined>(undefined);
  const [rollbackTarget, setRollbackTarget] = useState<Lesson | null>(null);
  const [rollbackError, setRollbackError] = useState<string | null>(null);
  const [rollbackErrorCode, setRollbackErrorCode] = useState<string | undefined>(undefined);
  const [moveTarget, setMoveTarget] = useState<Lesson | null>(null);
  const [moveStartsAt, setMoveStartsAt] = useState("");
  const [moveDuration, setMoveDuration] = useState("45");
  const [moveError, setMoveError] = useState<ReactNode | null>(null);
  const [moveErrorCode, setMoveErrorCode] = useState<string | undefined>(undefined);
  const [moveErrorTitle, setMoveErrorTitle] = useState("Unable to move lesson");
  const [noteTarget, setNoteTarget] = useState<Lesson | null>(null);
  const [skills, setSkills] = useState<string[]>([]);
  const [rating, setRating] = useState("4");
  const [comment, setComment] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const [breakdownLessons, setBreakdownLessons] = useState<Lesson[] | null>(null);
  const [breakdownVehicleName, setBreakdownVehicleName] = useState<string | null>(null);

  const dateRange = useMemo(() => {
    if (fromDate && toDate) return { from: fromDate, to: toDate };
    return getIstDayRange(formatDateInputIST(new Date()));
  }, [fromDate, toDate]);

  const loadLessons = useCallback(
    async (silent = false) => {
      if (!silent) {
        setIsLoading(true);
        setError(null);
        setErrorCode(undefined);
      }
      const [sessionResult, schoolResult, learnersResult] = await Promise.all([
        getAuthMe(),
        getPublicSchoolProfile(),
        mode === "staff" ? getLearners() : Promise.resolve(null),
      ]);
      if ("data" in schoolResult) {
        schoolNameRef.current = schoolResult.data.name;
        setSchoolName(schoolResult.data.name);
      }
      if (learnersResult && "data" in learnersResult) {
        setLearnerPhoneById(
          Object.fromEntries(learnersResult.data.items.map((item) => [item.id, item.phone]))
        );
      }
      if ("error" in sessionResult) {
        if (!silent) {
          setErrorCode(sessionResult.error.error.code);
          setError(sessionResult.error.error.message);
          setIsLoading(false);
        }
        return;
      }

      setSession(sessionResult.data);
      const result = await getLessons({
        from: dateRange.from,
        to: dateRange.to,
        instructorId: mode === "instructor" ? sessionResult.data.instructorId : undefined,
        learnerId: mode === "learner" ? sessionResult.data.learnerId : undefined,
      });
      if ("error" in result) {
        if (!silent) {
          setErrorCode(result.error.error.code);
          setError(result.error.error.message);
          setLessons([]);
        }
      } else {
        setLessons(result.data.items);
      }
      if (!silent) {
        setIsLoading(false);
      }
    },
    [dateRange, mode]
  );

  useEffect(() => {
    loadLessons();
  }, [loadLessons, refreshKey]);

  useLiveEvents(
    LESSON_BOARD_EVENT_TYPES,
    (event) => {
      loadLessons(true);
      const isBreakdown =
        event.type === "vehicle.status_changed" &&
        event.message.toLowerCase().includes("broke down");
      const isSelfAction = Date.now() < suppressLocalEventUntilRef.current;
      if (isSelfAction && !isBreakdown) return;
      if (mode === "instructor") {
        if (
          event.type === "lesson.booked" ||
          event.type === "lesson.moved" ||
          event.type === "lesson.cancelled" ||
          event.type === "lesson.rolled_back" ||
          event.type === "vehicle.status_changed"
        ) {
          showToast(
            `${formatSchoolToastPrefix(schoolNameRef.current)}: ${formatBoardToastMessage(event.type, event.message)}`,
            isBreakdown ? "error" : "info"
          );
        }
      } else if (isBreakdown) {
        showToast(`${formatSchoolToastPrefix(schoolNameRef.current)}: ${event.message}`, "error");
      }
    },
    () => {
      loadLessons(true);
    }
  );

  function triggerRefresh() {
    setRefreshKey((value) => value + 1);
    onChanged?.();
  }

  async function handleComplete(lesson: Lesson) {
    setError(null);
    setErrorCode(undefined);
    setBusyLessonId(lesson.id);
    suppressLocalEventUntilRef.current = Date.now() + 2_000;
    const result = await completeLesson(lesson.id);
    setBusyLessonId(null);
    if ("error" in result) {
      setErrorCode(result.error.error.code);
      setError(result.error.error.message);
      return;
    }
    setSuccess(`${formatSchoolToastPrefix(schoolName)}: lesson marked complete.`);
    triggerRefresh();
  }

  async function handleNoShow(lesson: Lesson) {
    setError(null);
    setErrorCode(undefined);
    setBusyLessonId(lesson.id);
    suppressLocalEventUntilRef.current = Date.now() + 2_000;
    const result = await markLessonNoShow(lesson.id);
    setBusyLessonId(null);
    if ("error" in result) {
      setErrorCode(result.error.error.code);
      setError(result.error.error.message);
      return;
    }
    setSuccess(`${formatSchoolToastPrefix(schoolName)}: lesson marked as no-show.`);
    triggerRefresh();
  }

  async function handleRollback() {
    if (!rollbackTarget) return;
    setRollbackError(null);
    setRollbackErrorCode(undefined);
    setBusyLessonId(rollbackTarget.id);
    suppressLocalEventUntilRef.current = Date.now() + 2_000;
    const result = await rollbackLesson(rollbackTarget.id);
    setBusyLessonId(null);
    if ("error" in result) {
      setRollbackErrorCode(result.error.error.code);
      setRollbackError(result.error.error.message);
      return;
    }
    setRollbackTarget(null);
    setSuccess(`${formatSchoolToastPrefix(schoolName)}: lesson rolled back to scheduled.`);
    triggerRefresh();
  }

  async function handleReportBreakdown(lesson: Lesson) {
    setError(null);
    setErrorCode(undefined);
    setBusyLessonId(lesson.id);
    suppressLocalEventUntilRef.current = Date.now() + 2_000;
    const result = await reportVehicleBreakdown(lesson.vehicleId);
    setBusyLessonId(null);
    if ("error" in result) {
      setErrorCode(result.error.error.code);
      setError(result.error.error.message);
      return;
    }
    setBreakdownVehicleName(
      formatVehicleLabel(result.data.vehicle.vehicleName, result.data.vehicle.makeModel)
    );
    setBreakdownLessons(result.data.affectedLessons);
    setSuccess(
      `${formatSchoolToastPrefix(schoolName)}: ${result.data.vehicle.vehicleName} reported as breakdown.`
    );
    triggerRefresh();
  }

  async function handleCancel() {
    if (!cancelTarget) return;
    setCancelError(null);
    setCancelErrorCode(undefined);
    setBusyLessonId(cancelTarget.id);
    suppressLocalEventUntilRef.current = Date.now() + 2_000;
    const result = await cancelLesson(cancelTarget.id);
    setBusyLessonId(null);
    if ("error" in result) {
      setCancelErrorCode(result.error.error.code);
      setCancelError(result.error.error.message);
      return;
    }
    const prefix = formatSchoolToastPrefix(schoolName);
    const statusText =
      result.data.status === "CANCELLED_FREE"
        ? `${prefix}: lesson cancelled (credit returned).`
        : `${prefix}: lesson cancelled (late cancellation, credit used).`;
    setCancelTarget(null);
    setSuccess(statusText);
    triggerRefresh();
  }

  async function handleMove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!moveTarget) return;
    setMoveError(null);
    setMoveErrorCode(undefined);
    const parsed = moveLessonSchema.safeParse({ startsAt: moveStartsAt });
    if (!parsed.success) {
      setMoveErrorTitle("Check the new time");
      setMoveError(parsed.error.issues[0]?.message ?? "Choose a new time.");
      return;
    }
    const durationCheck = validateDurationInput(moveDuration);
    if (durationCheck.error || durationCheck.minutes === undefined) {
      setMoveErrorTitle("Check the duration");
      setMoveError(durationCheck.error ?? "Enter a valid duration.");
      return;
    }

    setBusyLessonId(moveTarget.id);
    suppressLocalEventUntilRef.current = Date.now() + 2_000;
    const startsAt = toIstIsoFromDateTimeInput(parsed.data.startsAt);
    const result = await moveLesson(moveTarget.id, {
      startsAt,
      durationMinutes: durationCheck.minutes,
    });
    setBusyLessonId(null);
    if ("error" in result) {
      const apiError = result.error.error;
      setMoveErrorCode(apiError.code);
      setMoveErrorTitle(
        apiError.code === "LESSON_OVERLAP" ? "This time is already booked" : "Unable to move lesson"
      );
      setMoveError(
        renderOverlapErrorMessage(apiError, {
          instructorName: moveTarget.instructorName,
          vehicleName: moveTarget.vehicleName,
          vehicleRegistration: moveTarget.vehicleRegistration,
          learnerName: moveTarget.learnerName,
        })
      );
      return;
    }
    const prefix = formatSchoolToastPrefix(schoolName);
    const movedVehicle = formatVehicleLabel(result.data.vehicleName, result.data.makeModel);
    setMoveTarget(null);
    setSuccess(
      `${prefix}: ${moveTarget.learnerName}'s ${formatTimeIST(result.data.startsAt)} lesson moved to ${movedVehicle}.`
    );
    triggerRefresh();
  }

  async function handleSaveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!noteTarget) return;
    setNoteError(null);
    const parsed = progressNoteSchema.safeParse({
      lessonId: noteTarget.id,
      skills,
      rating,
      comment: comment || undefined,
    });
    if (!parsed.success) {
      setNoteError(parsed.error.issues[0]?.message ?? "Check the progress note.");
      return;
    }

    setBusyLessonId(noteTarget.id);
    const result = await createProgressNote(parsed.data);
    setBusyLessonId(null);
    if ("error" in result) {
      setNoteError(result.error.error.message);
      return;
    }
    setNoteTarget(null);
    setSkills([]);
    setRating("4");
    setComment("");
    setSuccess("Progress note saved.");
    triggerRefresh();
  }

  function toggleSkill(skill: string) {
    setSkills((current) =>
      current.includes(skill) ? current.filter((item) => item !== skill) : [...current, skill]
    );
  }

  const isInstructor = mode === "instructor" && session?.role === "INSTRUCTOR";
  const canOwnerRollback = mode === "staff" && session?.role === "OWNER";
  const canCancelAndMove =
    mode !== "instructor" &&
    (session?.role === "LEARNER" || session?.role === "STAFF" || session?.role === "OWNER");

  function renderStaffWhatsAppReminder(lesson: Lesson) {
    if (mode !== "staff" || lesson.status !== "SCHEDULED") return null;
    const waUrl = buildLessonReminderWhatsAppUrl({
      phone: learnerPhoneById[lesson.learnerId] ?? "",
      learnerName: lesson.learnerName,
      date: formatDateIST(lesson.startsAt),
      time: formatTimeIST(lesson.startsAt),
      instructorName: lesson.instructorName,
      vehicleName: lesson.vehicleName,
      pickupAddress: lesson.pickupAddress,
      schoolName,
    });
    if (!waUrl) return null;
    return (
      <a
        className="inline-flex items-center justify-center rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-900 transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary whitespace-nowrap"
        href={waUrl}
        rel="noopener noreferrer"
        target="_blank"
      >
        Remind on WhatsApp
      </a>
    );
  }

  return (
    <div className="space-y-5">
      {error ? (
        <ErrorBanner
          code={errorCode}
          message={error}
          onDismiss={() => {
            setError(null);
            setErrorCode(undefined);
          }}
        />
      ) : null}
      {success ? (
        <Toast message={success} onDismiss={() => setSuccess(null)} variant="success" />
      ) : null}

      {breakdownLessons !== null ? (
        <Card className="border-l-4 border-l-red-600 bg-red-50/60">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-red-900">
                {breakdownVehicleName} · Breakdown reported
              </h2>
              <p className="mt-1 text-sm text-red-800">
                {breakdownLessons.length
                  ? `${breakdownLessons.length} future scheduled lesson(s) need to be moved by staff:`
                  : "No future scheduled lessons were affected on this vehicle."}
              </p>
            </div>
            <Button onClick={() => setBreakdownLessons(null)} size="small" variant="ghost">
              Dismiss
            </Button>
          </div>
          {breakdownLessons.length ? (
            <ul className="mt-3 divide-y divide-red-200 rounded-md border border-red-200 bg-white">
              {breakdownLessons.map((affected) => (
                <li
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm text-[#111111]"
                  key={affected.id}
                >
                  <span className="font-medium tabular-nums">
                    {formatDateTimeIST(affected.startsAt)}
                  </span>
                  <span>
                    {affected.learnerName} · {affected.instructorName}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
      ) : null}

      {isLoading ? (
        <div className="flex min-h-56 items-center justify-center">
          <Spinner label="Loading lessons" />
        </div>
      ) : error && lessons.length === 0 ? (
        <EmptyState
          description="Try again when the service is available."
          title="Lessons could not be loaded"
        />
      ) : lessons.length === 0 ? (
        <EmptyState
          description="There are no lessons scheduled for this date."
          title="No lessons scheduled"
        />
      ) : (
        <div className="space-y-3">
          {lessons.map((lesson) => (
            <Card className="space-y-4" key={lesson.id}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-semibold text-[#111111] tabular-nums">
                    {formatDateTimeIST(lesson.startsAt)} – {formatTimeIST(lesson.endsAt)}
                  </p>
                  <p className="mt-1 text-sm text-[#4B5563]">
                    {lesson.learnerName} · {lesson.instructorName} ·{" "}
                    {formatVehicleLabel(lesson.vehicleName, lesson.makeModel)}
                  </p>
                  <p className="text-xs text-[#4B5563] tabular-nums">
                    {lesson.vehicleRegistration}
                  </p>
                  <p className="mt-1 text-xs text-[#4B5563] tabular-nums">
                    {formatLessonProgressLabel(lesson)}
                    {lesson.isTrial && lesson.lessonNumber !== null ? " · Trial" : ""}
                    {lesson.isExtra ? ` · Extra (₹${lesson.chargeAmount})` : ""}
                  </p>
                  {lesson.pickupAddress ? (
                    <p className="mt-1 text-xs text-[#4B5563]">Pickup: {lesson.pickupAddress}</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {lesson.needsNewInstructor ? (
                    <Badge variant="warning">Needs a new instructor</Badge>
                  ) : null}
                  <StatusBadge status={lesson.status} />
                </div>
              </div>

              {isInstructor || canCancelAndMove ? (
                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  {isInstructor ? (
                    <>
                      <Button
                        disabled={lesson.status !== "SCHEDULED"}
                        isLoading={busyLessonId === lesson.id}
                        onClick={() => handleComplete(lesson)}
                        size="small"
                      >
                        Complete
                      </Button>
                      <Button
                        disabled={lesson.status !== "SCHEDULED"}
                        isLoading={busyLessonId === lesson.id}
                        onClick={() => handleNoShow(lesson)}
                        size="small"
                        variant="secondary"
                      >
                        No-show
                      </Button>
                      {lesson.status === "COMPLETED" || lesson.status === "NO_SHOW" ? (
                        <Button
                          onClick={() => {
                            setRollbackError(null);
                            setRollbackErrorCode(undefined);
                            setRollbackTarget(lesson);
                          }}
                          size="small"
                          variant="outline-danger"
                        >
                          Rollback
                        </Button>
                      ) : null}
                      <Button
                        onClick={() => {
                          setNoteError(null);
                          setNoteTarget(lesson);
                        }}
                        size="small"
                        variant="secondary"
                      >
                        Add progress note
                      </Button>
                      <Button
                        isLoading={busyLessonId === lesson.id}
                        onClick={() => handleReportBreakdown(lesson)}
                        size="small"
                        variant="danger"
                      >
                        Report breakdown
                      </Button>
                    </>
                  ) : null}
                  {canOwnerRollback &&
                  (lesson.status === "COMPLETED" || lesson.status === "NO_SHOW") ? (
                    <Button
                      onClick={() => {
                        setRollbackError(null);
                        setRollbackErrorCode(undefined);
                        setRollbackTarget(lesson);
                      }}
                      size="small"
                      variant="outline-danger"
                    >
                      Rollback
                    </Button>
                  ) : null}
                  {canCancelAndMove && lesson.status === "SCHEDULED" ? (
                    <>
                      <Button
                        onClick={() => {
                          setMoveError(null);
                          setMoveErrorCode(undefined);
                          setMoveStartsAt(formatDateTimeInputIST(lesson.startsAt));
                          setMoveDuration(String(getLessonDurationMinutes(lesson)));
                          setMoveTarget(lesson);
                        }}
                        size="small"
                        variant="secondary"
                      >
                        Move
                      </Button>
                      <Button
                        onClick={() => {
                          setCancelError(null);
                          setCancelErrorCode(undefined);
                          setCancelTarget(lesson);
                        }}
                        size="small"
                        variant="danger"
                      >
                        Cancel
                      </Button>
                      {renderStaffWhatsAppReminder(lesson)}
                    </>
                  ) : null}
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      <CancelLessonDialog
        error={cancelError}
        errorCode={cancelErrorCode}
        isLoading={busyLessonId === cancelTarget?.id}
        lesson={cancelTarget}
        onCancel={() => {
          setCancelError(null);
          setCancelErrorCode(undefined);
          setCancelTarget(null);
        }}
        onConfirm={handleCancel}
      />

      <RollbackLessonDialog
        error={rollbackError}
        errorCode={rollbackErrorCode}
        isLoading={busyLessonId === rollbackTarget?.id}
        lesson={rollbackTarget}
        onCancel={() => {
          setRollbackError(null);
          setRollbackErrorCode(undefined);
          setRollbackTarget(null);
        }}
        onConfirm={handleRollback}
      />

      <Modal isOpen={Boolean(moveTarget)} onClose={() => setMoveTarget(null)} title="Move lesson">
        {moveTarget ? (
          <form className="space-y-4" noValidate onSubmit={handleMove}>
            <p className="text-sm leading-6 text-[#4B5563]">
              Lessons can be moved at least 3 hours before their current start time without using an
              extra credit.
            </p>
            {moveError ? (
              <ErrorBanner
                code={moveErrorCode}
                message={moveError}
                onDismiss={() => {
                  setMoveError(null);
                  setMoveErrorCode(undefined);
                }}
                title={moveErrorTitle}
                tone={moveErrorCode === "VALIDATION_FAILED" ? "warning" : undefined}
              />
            ) : null}
            <Input
              hint="24-hour IST format (for 7:30 pm enter 19:30; 7:30 am tomorrow is 20-12-2026 07:30)"
              label="New lesson date and time (IST)"
              onChange={(event) => setMoveStartsAt(event.target.value)}
              required
              type="datetime-local"
              value={moveStartsAt}
            />
            <Input
              hint={(() => {
                const startPart = moveStartsAt.split("T")[1] ?? "";
                const endLabel = formatEndClockHHMM(startPart, Number(moveDuration));
                return endLabel ? `Ends at ${endLabel}` : "20 to 120 minutes, in 5-minute steps";
              })()}
              label="Duration (minutes)"
              max={120}
              min={20}
              onChange={(event) => setMoveDuration(event.target.value)}
              step={5}
              type="number"
              value={moveDuration}
            />
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button onClick={() => setMoveTarget(null)} variant="secondary">
                Keep current time
              </Button>
              <Button isLoading={busyLessonId === moveTarget.id} type="submit">
                Save new time
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      <Modal
        isOpen={Boolean(noteTarget)}
        onClose={() => setNoteTarget(null)}
        title="Add progress note"
      >
        {noteTarget ? (
          <form className="space-y-5" onSubmit={handleSaveNote}>
            {noteError ? (
              <ErrorBanner message={noteError} onDismiss={() => setNoteError(null)} />
            ) : null}
            <fieldset>
              <legend className="text-sm font-medium text-[#111827]">Skills practised</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {skillOptions.map((skill) => {
                  const isSelected = skills.includes(skill);
                  return (
                    <button
                      aria-pressed={isSelected}
                      className={`min-h-10 rounded-md border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732] ${
                        isSelected
                          ? "border-[#E45732] bg-[#FDF2EE] text-indigo-800"
                          : "border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F8F9FB]"
                      }`}
                      key={skill}
                      onClick={() => toggleSkill(skill)}
                      type="button"
                    >
                      {skill}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <fieldset>
              <legend className="text-sm font-medium text-[#111827]">Rating (1–5)</legend>
              <div className="mt-2 flex gap-2">
                {[1, 2, 3, 4, 5].map((score) => (
                  <label
                    className={`flex size-11 cursor-pointer items-center justify-center rounded-lg border text-sm font-semibold tabular-nums ${
                      rating === String(score)
                        ? "border-[#E45732] bg-[#FDF2EE] text-[#E45732]"
                        : "border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F8F9FB]"
                    }`}
                    key={score}
                  >
                    <input
                      checked={rating === String(score)}
                      className="sr-only"
                      name="rating"
                      onChange={() => setRating(String(score))}
                      type="radio"
                      value={score}
                    />
                    {score}
                  </label>
                ))}
              </div>
            </fieldset>
            <Textarea
              label="Comment (optional)"
              onChange={(event) => setComment(event.target.value)}
              rows={3}
              value={comment}
            />
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button onClick={() => setNoteTarget(null)} variant="secondary">
                Cancel
              </Button>
              <Button isLoading={busyLessonId === noteTarget.id} type="submit">
                Save note
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
