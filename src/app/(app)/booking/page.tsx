"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useSearchParams } from "next/navigation";
import { z } from "zod";
import {
  bookLesson,
  cancelLesson,
  getAuthMe,
  getLearners,
  getLessons,
  getSlots,
  moveLesson,
  type AuthSession,
  type LearnerSummary,
  type Lesson,
  type Slot,
} from "@/lib/api-client";
import { CancelLessonDialog, renderOverlapErrorMessage } from "@/components/lesson-board";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { Toast } from "@/components/ui/toast";
import {
  formatDateIST,
  formatDateInputIST,
  formatDateTimeIST,
  formatDateTimeInputIST,
  formatLessonProgressLabel,
  formatTimeIST,
  getIstDayRange,
  toIstIsoFromDateTimeInput,
} from "@/lib/format";

const bookingSchema = z.object({
  learnerId: z.string().min(1, "Choose a learner."),
  date: z.string().min(1, "Choose a date."),
  startsAt: z.string().datetime({ offset: true }),
  instructorId: z.string().min(1),
  vehicleId: z.string().min(1),
});

function BookingContent() {
  const searchParams = useSearchParams();
  const initialLearnerId = searchParams.get("learnerId") ?? "";
  const initialTrial = searchParams.get("trial") === "1";

  const [session, setSession] = useState<AuthSession | null>(null);
  const [learners, setLearners] = useState<LearnerSummary[]>([]);
  const [learnerId, setLearnerId] = useState(initialLearnerId);
  const [date, setDate] = useState(formatDateInputIST(new Date()));
  const [slots, setSlots] = useState<Slot[]>([]);
  const [dayLessons, setDayLessons] = useState<Lesson[]>([]);
  const [selectedStart, setSelectedStart] = useState("");
  const [pickupAddress, setPickupAddress] = useState("");
  const [isTrial, setIsTrial] = useState(initialTrial);
  const [isLoading, setIsLoading] = useState(true);
  const [isBooking, setIsBooking] = useState(false);
  const [busyLessonId, setBusyLessonId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [overlapBanner, setOverlapBanner] = useState<ReactNode | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Lesson | null>(null);
  const [moveTarget, setMoveTarget] = useState<Lesson | null>(null);
  const [moveStartsAt, setMoveStartsAt] = useState("");
  const [moveError, setMoveError] = useState<ReactNode | null>(null);

  const selectedSlot = useMemo(
    () => slots.find((slot) => slot.startsAt === selectedStart),
    [selectedStart, slots]
  );
  const selectedLearner = useMemo(
    () => learners.find((learner) => learner.id === learnerId),
    [learnerId, learners]
  );

  useEffect(() => {
    if (selectedLearner?.status === "PROSPECT") {
      setIsTrial(true);
    }
  }, [selectedLearner]);

  useEffect(() => {
    let isMounted = true;

    async function loadBookingPage() {
      setIsLoading(true);
      setError(null);
      const sessionResult = await getAuthMe();
      if (!isMounted) return;
      if ("error" in sessionResult) {
        setError(sessionResult.error.error.message);
        setIsLoading(false);
        return;
      }

      setSession(sessionResult.data);
      if (sessionResult.data.role !== "LEARNER") {
        const learnerResult = await getLearners();
        if (!isMounted) return;
        if ("error" in learnerResult) {
          setError(learnerResult.error.error.message);
        } else {
          setLearners(learnerResult.data.items);
        }
      } else {
        setLearnerId(sessionResult.data.learnerId ?? "");
      }
      setIsLoading(false);
    }

    loadBookingPage();
    return () => {
      isMounted = false;
    };
  }, []);

  const loadSlotsAndLessons = useCallback(async () => {
    if (!session || !date) return;
    const currentLearnerId = session.role === "LEARNER" ? session.learnerId : learnerId;
    const dayRange = getIstDayRange(date);

    const [slotsResult, lessonsResult] = await Promise.all([
      getSlots({ learnerId: currentLearnerId || undefined, date }),
      getLessons({
        from: dayRange.from,
        to: dayRange.to,
        learnerId: currentLearnerId || undefined,
      }),
    ]);

    if ("error" in slotsResult) {
      setError(slotsResult.error.error.message);
      setSlots([]);
    } else {
      setSlots(slotsResult.data.items);
      setError(null);
    }

    if ("data" in lessonsResult) {
      setDayLessons(lessonsResult.data.items);
    }
    setSelectedStart("");
  }, [date, learnerId, session]);

  useEffect(() => {
    loadSlotsAndLessons();
  }, [loadSlotsAndLessons]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setOverlapBanner(null);
    setSuccessMessage(null);
    const activeLearnerId = session?.role === "LEARNER" ? session.learnerId : learnerId;
    const parsed = bookingSchema.safeParse({
      learnerId: activeLearnerId,
      date,
      startsAt: selectedSlot?.startsAt,
      instructorId: selectedSlot?.instructorId,
      vehicleId: selectedSlot?.vehicleId,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Choose a learner and an available slot.");
      return;
    }

    setIsBooking(true);
    const result = await bookLesson({
      learnerId: parsed.data.learnerId,
      instructorId: parsed.data.instructorId,
      vehicleId: parsed.data.vehicleId,
      startsAt: parsed.data.startsAt,
      pickupAddress: pickupAddress.trim() || undefined,
      isTrial: session?.role === "LEARNER" ? false : isTrial,
    });
    setIsBooking(false);
    if ("error" in result) {
      const apiError = result.error.error;
      if (apiError.code === "LESSON_OVERLAP") {
        setOverlapBanner(
          renderOverlapErrorMessage(apiError, {
            instructorName: selectedSlot?.instructorName,
            vehicleRegistration: selectedSlot?.vehicleRegistration,
            learnerName: selectedLearner?.name,
          })
        );
        return;
      }
      setError(apiError.message);
      return;
    }

    setSuccessMessage(
      result.data.isExtra
        ? `Extra lesson booked (charge ${result.data.chargeAmount}).`
        : "Lesson booked."
    );
    setSelectedStart("");
    await loadSlotsAndLessons();
  }

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    setError(null);
    setBusyLessonId(cancelTarget.id);
    const result = await cancelLesson(cancelTarget.id);
    setBusyLessonId(null);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    const statusMsg =
      result.data.status === "CANCELLED_FREE"
        ? "Lesson cancelled — credit returned and slot freed."
        : "Late cancellation — credit used and slot freed.";
    setCancelTarget(null);
    setSuccessMessage(statusMsg);
    await loadSlotsAndLessons();
  }

  async function handleMoveSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!moveTarget) return;
    setMoveError(null);
    if (!moveStartsAt) {
      setMoveError("Choose a new lesson date and time.");
      return;
    }
    setBusyLessonId(moveTarget.id);
    const result = await moveLesson(moveTarget.id, {
      startsAt: toIstIsoFromDateTimeInput(moveStartsAt),
    });
    setBusyLessonId(null);
    if ("error" in result) {
      setMoveError(
        renderOverlapErrorMessage(result.error.error, {
          instructorName: moveTarget.instructorName,
          vehicleRegistration: moveTarget.vehicleRegistration,
          learnerName: moveTarget.learnerName,
        })
      );
      return;
    }
    setMoveTarget(null);
    setSuccessMessage("Lesson moved.");
    await loadSlotsAndLessons();
  }

  if (isLoading) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <Spinner label="Loading available slots" />
      </div>
    );
  }

  const isStaffOrOwner = session?.role === "OWNER" || session?.role === "STAFF";

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        description="Select a learner, date (IST), and open slot; move or cancel scheduled lessons."
        title="Booking"
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {overlapBanner ? (
        <ErrorBanner
          message={overlapBanner}
          onDismiss={() => setOverlapBanner(null)}
          title="409 Lesson overlap — cannot double-book"
        />
      ) : null}
      {successMessage ? (
        <Toast
          message={successMessage}
          onDismiss={() => setSuccessMessage(null)}
          variant="success"
        />
      ) : null}

      <Card>
        <form className="space-y-5" onSubmit={handleSubmit}>
          <div className="grid gap-4 sm:grid-cols-2">
            {session?.role !== "LEARNER" ? (
              <Select
                label="Learner"
                onChange={(event) => setLearnerId(event.target.value)}
                placeholder="Choose a learner"
                value={learnerId}
              >
                {learners.map((learner) => (
                  <option key={learner.id} value={learner.id}>
                    {learner.name} · {learner.phone} ({learner.status})
                  </option>
                ))}
              </Select>
            ) : (
              <div>
                <p className="text-sm font-medium text-slate-800">Learner</p>
                <p className="mt-2 text-sm text-slate-700">{session.name}</p>
              </div>
            )}

            <Input
              label="Lesson date (IST)"
              min={formatDateInputIST(new Date())}
              onChange={(event) => setDate(event.target.value)}
              type="date"
              value={date}
            />
          </div>

          {selectedLearner ? (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
              <StatusBadge status={selectedLearner.status} />
              {selectedLearner.activeEnrollment ? (
                <span className="tabular-nums">
                  {selectedLearner.activeEnrollment.courseName} · Lesson{" "}
                  {Math.max(
                    0,
                    selectedLearner.activeEnrollment.lessonCount -
                      selectedLearner.activeEnrollment.lessonsRemaining
                  )}{" "}
                  of {selectedLearner.activeEnrollment.lessonCount} (
                  {selectedLearner.activeEnrollment.lessonsRemaining} left)
                </span>
              ) : (
                <span>No active course — trial lesson applies</span>
              )}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Pickup address (optional)"
              onChange={(event) => setPickupAddress(event.target.value)}
              placeholder="Leave blank for school default"
              value={pickupAddress}
            />
            {isStaffOrOwner ? (
              <div className="flex items-end pb-1">
                <label className="flex min-h-11 items-center gap-2.5 text-sm text-slate-800">
                  <input
                    checked={isTrial}
                    className="size-4 accent-primary"
                    onChange={(event) => setIsTrial(event.target.checked)}
                    type="checkbox"
                  />
                  Book as trial lesson (prospect, no enrollment)
                </label>
              </div>
            ) : null}
          </div>

          <fieldset>
            <legend className="text-sm font-medium text-slate-800">
              Free slots on {formatDateIST(new Date(`${date}T00:00:00+05:30`))} (06:00–20:00 IST)
            </legend>
            {slots.length ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {slots.map((slot) => {
                  const isSelected = selectedStart === slot.startsAt;
                  return (
                    <label
                      className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-lg border p-3 focus-within:ring-2 focus-within:ring-primary ${
                        isSelected
                          ? "border-primary bg-indigo-50"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      }`}
                      key={`${slot.instructorId}-${slot.vehicleId}-${slot.startsAt}`}
                    >
                      <input
                        checked={isSelected}
                        className="size-4 accent-primary"
                        name="slot"
                        onChange={() => setSelectedStart(slot.startsAt)}
                        type="radio"
                        value={slot.startsAt}
                      />
                      <span>
                        <span className="block font-semibold text-slate-900 tabular-nums">
                          {formatTimeIST(slot.startsAt)} – {formatTimeIST(slot.endsAt)}
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-600">
                          {slot.instructorName} · {slot.vehicleRegistration}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            ) : (
              <div className="mt-3">
                <EmptyState
                  description="Try another date or learner to see available instructor and vehicle slots."
                  title="No free slots"
                />
              </div>
            )}
          </fieldset>

          <div className="flex justify-end pt-2">
            <Button
              disabled={!selectedStart || (session?.role !== "LEARNER" && !learnerId)}
              isLoading={isBooking}
              type="submit"
            >
              {isTrial && isStaffOrOwner ? "Book trial lesson" : "Book lesson"}
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            Scheduled lessons on {formatDateIST(new Date(`${date}T00:00:00+05:30`))}
          </h2>
          <Badge variant="neutral">{dayLessons.length}</Badge>
        </div>
        {dayLessons.length ? (
          <ul className="mt-4 divide-y divide-slate-100">
            {dayLessons.map((lesson) => (
              <li
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                key={lesson.id}
              >
                <div>
                  <p className="font-medium text-slate-900 tabular-nums">
                    {formatTimeIST(lesson.startsAt)} – {formatTimeIST(lesson.endsAt)} ·{" "}
                    {lesson.learnerName}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {lesson.instructorName} · {lesson.vehicleRegistration} ·{" "}
                    {formatLessonProgressLabel(lesson)}
                    {lesson.isTrial && lesson.lessonNumber !== null ? " · Trial" : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={lesson.status} />
                  {lesson.status === "SCHEDULED" ? (
                    <>
                      <Button
                        onClick={() => {
                          setMoveError(null);
                          setMoveStartsAt(formatDateTimeInputIST(lesson.startsAt));
                          setMoveTarget(lesson);
                        }}
                        size="small"
                        variant="secondary"
                      >
                        Move
                      </Button>
                      <Button onClick={() => setCancelTarget(lesson)} size="small" variant="danger">
                        Cancel
                      </Button>
                    </>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-600">No lessons booked for this date yet.</p>
        )}
      </Card>

      <CancelLessonDialog
        isLoading={busyLessonId === cancelTarget?.id}
        lesson={cancelTarget}
        onCancel={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />

      <Modal isOpen={Boolean(moveTarget)} onClose={() => setMoveTarget(null)} title="Move lesson">
        {moveTarget ? (
          <form className="space-y-4" onSubmit={handleMoveSubmit}>
            <p className="text-sm text-slate-600">
              Moving a lesson requires at least 3 hours notice before its current start time.
            </p>
            {moveError ? (
              <ErrorBanner
                message={moveError}
                onDismiss={() => setMoveError(null)}
                title="Unable to move lesson"
              />
            ) : null}
            <Input
              label="New date and time (IST)"
              min={formatDateTimeInputIST(new Date())}
              onChange={(event) => setMoveStartsAt(event.target.value)}
              required
              type="datetime-local"
              value={moveStartsAt}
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
    </div>
  );
}

export default function BookingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-64 items-center justify-center">
          <Spinner label="Loading booking workspace" />
        </div>
      }
    >
      <BookingContent />
    </Suspense>
  );
}
