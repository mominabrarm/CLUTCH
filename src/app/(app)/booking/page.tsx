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
  getInstructors,
  getLearner,
  getLearners,
  getLessons,
  getSlots,
  getVehicles,
  moveLesson,
  type AuthSession,
  type Instructor,
  type LearnerSummary,
  type Lesson,
  type Slot,
  type Vehicle,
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

const GENDER_LABEL: Record<Instructor["gender"], string> = {
  FEMALE: "Female",
  MALE: "Male",
  OTHER: "Other",
};

const SHIFT_LABEL: Record<Instructor["shift"], string> = {
  MORNING: "Morning (06:00 am–01:00 pm)",
  EVENING: "Evening (01:00 pm–08:00 pm)",
};

const VEHICLE_TYPE_LABEL: Record<Vehicle["type"], string> = {
  CAR: "Car",
  SCOOTER: "Scooter",
};

function BookingContent() {
  const searchParams = useSearchParams();
  const initialLearnerId = searchParams.get("learnerId") ?? "";
  const initialTrial = searchParams.get("trial") === "1";

  const [session, setSession] = useState<AuthSession | null>(null);
  const [learners, setLearners] = useState<LearnerSummary[]>([]);
  const [instructorsById, setInstructorsById] = useState<Record<string, Instructor>>({});
  const [vehiclesById, setVehiclesById] = useState<Record<string, Vehicle>>({});
  const [learnerId, setLearnerId] = useState(initialLearnerId);
  const [date, setDate] = useState(formatDateInputIST(new Date()));
  const [slots, setSlots] = useState<Slot[]>([]);
  const [dayLessons, setDayLessons] = useState<Lesson[]>([]);
  const [selectedStart, setSelectedStart] = useState("");
  const [selectedInstructorId, setSelectedInstructorId] = useState("");
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [allowAnySelection, setAllowAnySelection] = useState(false);
  const [vehicleTypeFilter, setVehicleTypeFilter] = useState<"ALL" | Vehicle["type"]>("ALL");
  const [pickupAddress, setPickupAddress] = useState("");
  const [isTrial, setIsTrial] = useState(initialTrial);
  const [isLoading, setIsLoading] = useState(true);
  const [isBooking, setIsBooking] = useState(false);
  const [busyLessonId, setBusyLessonId] = useState<string | null>(null);
  const [error, setError] = useState<{ title?: string; message: string } | null>(null);
  const [overlapBanner, setOverlapBanner] = useState<ReactNode | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Lesson | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [moveTarget, setMoveTarget] = useState<Lesson | null>(null);
  const [moveStartsAt, setMoveStartsAt] = useState("");
  const [moveError, setMoveError] = useState<ReactNode | null>(null);
  const [moveErrorTitle, setMoveErrorTitle] = useState("Unable to move lesson");

  const isOverrideMode =
    allowAnySelection && (session?.role === "OWNER" || session?.role === "STAFF");

  const timeOptions = useMemo(() => {
    if (isOverrideMode && date) {
      const dayMidnightMs = new Date(`${date}T00:00:00+05:30`).getTime();
      const durationMinutes = vehicleTypeFilter === "SCOOTER" ? 30 : 45;
      const allTimes: Array<{ startsAt: string; endsAt: string; labelIST: string }> = [];
      for (let minute = 6 * 60; minute <= 19 * 60 + 45; minute += 15) {
        const startsAtIso = new Date(dayMidnightMs + minute * 60_000).toISOString();
        const endsAtIso = new Date(
          dayMidnightMs + (minute + durationMinutes) * 60_000
        ).toISOString();
        allTimes.push({
          startsAt: startsAtIso,
          endsAt: endsAtIso,
          labelIST: formatTimeIST(startsAtIso),
        });
      }
      return allTimes;
    }

    const seen = new Set<string>();
    const grouped: Array<{ startsAt: string; endsAt: string; labelIST: string }> = [];
    for (const slot of slots) {
      if (seen.has(slot.startsAt)) continue;
      seen.add(slot.startsAt);
      grouped.push({
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        labelIST: formatTimeIST(slot.startsAt),
      });
    }
    return grouped.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  }, [date, isOverrideMode, slots, vehicleTypeFilter]);

  const freeInstructorIdsAtStart = useMemo(() => {
    const ids = new Set<string>();
    for (const slot of slots) {
      if (slot.startsAt === selectedStart) {
        ids.add(slot.instructorId);
      }
    }
    return ids;
  }, [selectedStart, slots]);

  const instructorOptions = useMemo(() => {
    if (!selectedStart) return [];
    if (isOverrideMode) {
      return Object.values(instructorsById)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((instructor) => {
          let availability = " · Busy / shift clash";
          if (instructor.status === "ON_LEAVE") {
            availability = " · On leave";
          } else if (freeInstructorIdsAtStart.has(instructor.id)) {
            availability = " · Free";
          }
          return {
            instructorId: instructor.id,
            instructorName: instructor.name,
            detail: `${GENDER_LABEL[instructor.gender]} · ${SHIFT_LABEL[instructor.shift]}${availability}`,
          };
        });
    }

    const byId = new Map<
      string,
      { instructorId: string; instructorName: string; detail: string }
    >();
    for (const slot of slots) {
      if (slot.startsAt !== selectedStart || byId.has(slot.instructorId)) continue;
      const meta = instructorsById[slot.instructorId];
      const metaParts = meta ? [GENDER_LABEL[meta.gender], SHIFT_LABEL[meta.shift]] : [];
      byId.set(slot.instructorId, {
        instructorId: slot.instructorId,
        instructorName: slot.instructorName,
        detail: metaParts.join(" · "),
      });
    }
    return Array.from(byId.values()).sort((a, b) =>
      a.instructorName.localeCompare(b.instructorName)
    );
  }, [freeInstructorIdsAtStart, instructorsById, isOverrideMode, selectedStart, slots]);

  const vehicleOptions = useMemo(() => {
    if (!selectedStart || !selectedInstructorId) return [];
    if (isOverrideMode) {
      return Object.values(vehiclesById)
        .filter((vehicle) => vehicleTypeFilter === "ALL" || vehicle.type === vehicleTypeFilter)
        .sort((a, b) => a.registration.localeCompare(b.registration))
        .map((vehicle) => {
          const statusNote =
            vehicle.status === "AVAILABLE" ? "" : ` (${vehicle.status.replaceAll("_", " ")})`;
          return {
            vehicleId: vehicle.id,
            label: `${VEHICLE_TYPE_LABEL[vehicle.type]} · ${vehicle.registration}${statusNote}`,
          };
        });
    }

    return slots
      .filter(
        (slot) => slot.startsAt === selectedStart && slot.instructorId === selectedInstructorId
      )
      .sort((a, b) => a.vehicleRegistration.localeCompare(b.vehicleRegistration))
      .map((slot) => {
        const vehicle = vehiclesById[slot.vehicleId];
        const typeLabel = vehicle ? VEHICLE_TYPE_LABEL[vehicle.type] : "Vehicle";
        return {
          vehicleId: slot.vehicleId,
          label: `${typeLabel} · ${slot.vehicleRegistration}`,
        };
      });
  }, [isOverrideMode, selectedInstructorId, selectedStart, slots, vehicleTypeFilter, vehiclesById]);

  const selectedVehicleLabel = useMemo(
    () => vehicleOptions.find((option) => option.vehicleId === selectedVehicleId)?.label ?? "",
    [selectedVehicleId, vehicleOptions]
  );

  const selectedBookingTarget = useMemo(() => {
    if (!selectedStart || !selectedInstructorId || !selectedVehicleId) return undefined;
    const instructor = instructorsById[selectedInstructorId];
    const vehicle = vehiclesById[selectedVehicleId];
    const matchedSlot = slots.find(
      (slot) =>
        slot.startsAt === selectedStart &&
        slot.instructorId === selectedInstructorId &&
        slot.vehicleId === selectedVehicleId
    );
    if (matchedSlot) {
      return {
        startsAt: matchedSlot.startsAt,
        instructorId: matchedSlot.instructorId,
        instructorName: matchedSlot.instructorName,
        vehicleId: matchedSlot.vehicleId,
        vehicleRegistration: matchedSlot.vehicleRegistration,
      };
    }
    if (!isOverrideMode || !instructor || !vehicle) return undefined;
    return {
      startsAt: selectedStart,
      instructorId: instructor.id,
      instructorName: instructor.name,
      vehicleId: vehicle.id,
      vehicleRegistration: vehicle.registration,
    };
  }, [
    instructorsById,
    isOverrideMode,
    selectedInstructorId,
    selectedStart,
    selectedVehicleId,
    slots,
    vehiclesById,
  ]);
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
        setError({ title: "Session error", message: sessionResult.error.error.message });
        setIsLoading(false);
        return;
      }

      setSession(sessionResult.data);
      const selfLearnerId = sessionResult.data.learnerId;
      const [instructorsResult, vehiclesResult, learnersResult, selfLearnerResult] =
        await Promise.all([
          getInstructors(),
          getVehicles(),
          sessionResult.data.role !== "LEARNER" ? getLearners() : Promise.resolve(null),
          sessionResult.data.role === "LEARNER" && selfLearnerId
            ? getLearner(selfLearnerId)
            : Promise.resolve(null),
        ]);
      if (!isMounted) return;
      if ("data" in instructorsResult) {
        setInstructorsById(
          Object.fromEntries(instructorsResult.data.items.map((item) => [item.id, item]))
        );
      }
      if ("data" in vehiclesResult) {
        setVehiclesById(
          Object.fromEntries(vehiclesResult.data.items.map((item) => [item.id, item]))
        );
      }
      if (learnersResult) {
        if ("error" in learnersResult) {
          setError({
            title: "Unable to load learners",
            message: learnersResult.error.error.message,
          });
        } else {
          setLearners(learnersResult.data.items);
        }
      } else {
        setLearnerId(selfLearnerId ?? "");
        if (selfLearnerResult && "data" in selfLearnerResult) {
          setLearners([selfLearnerResult.data]);
        }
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

    setSelectedStart("");
    setSelectedInstructorId("");
    setSelectedVehicleId("");

    if (!currentLearnerId) {
      setSlots([]);
      setError(null);
      const lessonsResult = await getLessons({ from: dayRange.from, to: dayRange.to });
      if ("data" in lessonsResult) {
        setDayLessons(lessonsResult.data.items);
      }
      return;
    }

    const [slotsResult, lessonsResult] = await Promise.all([
      getSlots({ learnerId: currentLearnerId, date }),
      getLessons({
        from: dayRange.from,
        to: dayRange.to,
        learnerId: currentLearnerId,
      }),
    ]);

    if ("error" in slotsResult) {
      setError({ title: slotsResult.error.error.code, message: slotsResult.error.error.message });
      setSlots([]);
    } else {
      setSlots(slotsResult.data.items);
      setError(null);
    }

    if ("data" in lessonsResult) {
      setDayLessons(lessonsResult.data.items);
    }
  }, [date, learnerId, session]);

  useEffect(() => {
    loadSlotsAndLessons();
  }, [loadSlotsAndLessons]);

  function handleSelectTime(startsAt: string) {
    setSelectedStart(startsAt);
    setSelectedInstructorId("");
    setSelectedVehicleId("");
    setError(null);
    setOverlapBanner(null);
  }

  function handleSelectInstructor(instructorId: string) {
    setSelectedInstructorId(instructorId);
    setError(null);
    setOverlapBanner(null);
    if (isOverrideMode) {
      const firstVehicle = Object.values(vehiclesById)
        .filter((vehicle) => vehicleTypeFilter === "ALL" || vehicle.type === vehicleTypeFilter)
        .sort((a, b) => a.registration.localeCompare(b.registration))[0];
      setSelectedVehicleId(firstVehicle?.id ?? "");
      return;
    }
    const matching = slots
      .filter((slot) => slot.startsAt === selectedStart && slot.instructorId === instructorId)
      .sort((a, b) => a.vehicleRegistration.localeCompare(b.vehicleRegistration));
    setSelectedVehicleId(matching[0]?.vehicleId ?? "");
  }

  function handleSelectVehicleTypeFilter(nextFilter: "ALL" | Vehicle["type"]) {
    setVehicleTypeFilter(nextFilter);
    setError(null);
    setOverlapBanner(null);
    if (!selectedInstructorId) return;
    const firstVehicle = Object.values(vehiclesById)
      .filter((vehicle) => nextFilter === "ALL" || vehicle.type === nextFilter)
      .sort((a, b) => a.registration.localeCompare(b.registration))[0];
    setSelectedVehicleId(firstVehicle?.id ?? "");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setOverlapBanner(null);
    setSuccessMessage(null);
    const activeLearnerId = session?.role === "LEARNER" ? session.learnerId : learnerId;
    const parsed = bookingSchema.safeParse({
      learnerId: activeLearnerId,
      date,
      startsAt: selectedBookingTarget?.startsAt,
      instructorId: selectedBookingTarget?.instructorId,
      vehicleId: selectedBookingTarget?.vehicleId,
    });
    if (!parsed.success) {
      setError({
        title: "400 Validation failed",
        message: parsed.error.issues[0]?.message ?? "Choose a learner and an available slot.",
      });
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
            instructorName: selectedBookingTarget?.instructorName,
            vehicleRegistration: selectedBookingTarget?.vehicleRegistration,
            learnerName: selectedLearner?.name ?? session?.name,
          })
        );
        return;
      }
      setError({
        title: apiError.code.replaceAll("_", " "),
        message: apiError.message,
      });
      return;
    }

    setSuccessMessage(
      result.data.isExtra
        ? `Extra lesson booked (charge ${result.data.chargeAmount}).`
        : "Lesson booked."
    );
    setSelectedStart("");
    setSelectedInstructorId("");
    setSelectedVehicleId("");
    await loadSlotsAndLessons();
  }

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    setCancelError(null);
    setBusyLessonId(cancelTarget.id);
    const result = await cancelLesson(cancelTarget.id);
    setBusyLessonId(null);
    if ("error" in result) {
      setCancelError(result.error.error.message);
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
      setMoveErrorTitle("400 Validation failed");
      setMoveError("Choose a new lesson date and time.");
      return;
    }
    setBusyLessonId(moveTarget.id);
    const result = await moveLesson(moveTarget.id, {
      startsAt: toIstIsoFromDateTimeInput(moveStartsAt),
    });
    setBusyLessonId(null);
    if ("error" in result) {
      const apiError = result.error.error;
      setMoveErrorTitle(
        apiError.code === "LESSON_OVERLAP"
          ? "409 Lesson overlap"
          : apiError.code.replaceAll("_", " ")
      );
      setMoveError(
        renderOverlapErrorMessage(apiError, {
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

      {error ? (
        <ErrorBanner message={error.message} onDismiss={() => setError(null)} title={error.title} />
      ) : null}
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
                onChange={(event) => {
                  setLearnerId(event.target.value);
                  setSelectedStart("");
                  setSelectedInstructorId("");
                  setSelectedVehicleId("");
                }}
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
              onChange={(event) => {
                setDate(event.target.value);
                setSelectedStart("");
                setSelectedInstructorId("");
                setSelectedVehicleId("");
              }}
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
              <div className="flex flex-col justify-end gap-2 pb-1">
                <label className="flex min-h-9 items-center gap-2.5 text-sm text-slate-800">
                  <input
                    checked={isTrial}
                    className="size-4 accent-primary"
                    onChange={(event) => setIsTrial(event.target.checked)}
                    type="checkbox"
                  />
                  Book as trial lesson (prospect, no enrollment)
                </label>
                <label className="flex min-h-9 items-center gap-2.5 text-xs text-slate-700">
                  <input
                    checked={allowAnySelection}
                    className="size-4 accent-primary"
                    onChange={(event) => {
                      setAllowAnySelection(event.target.checked);
                      setSelectedStart("");
                      setSelectedInstructorId("");
                      setSelectedVehicleId("");
                      setError(null);
                      setOverlapBanner(null);
                    }}
                    type="checkbox"
                  />
                  Allow choosing any time, instructor &amp; vehicle (Car / Scooter — test 409 &amp;
                  422 guards)
                </label>
              </div>
            ) : null}
          </div>

          {timeOptions.length ? (
            <div className="max-w-sm">
              <Select
                label={`1. Time on ${formatDateIST(new Date(`${date}T00:00:00+05:30`))} (06:00 am–08:00 pm IST)`}
                onChange={(event) => handleSelectTime(event.target.value)}
                placeholder="Choose a start time"
                value={selectedStart}
              >
                {timeOptions.map((option) => (
                  <option key={option.startsAt} value={option.startsAt}>
                    {option.labelIST} – {formatTimeIST(option.endsAt)}
                  </option>
                ))}
              </Select>
            </div>
          ) : (
            <div>
              <p className="text-sm font-medium text-slate-800">
                1. Time on {formatDateIST(new Date(`${date}T00:00:00+05:30`))} (06:00 am–08:00 pm
                IST)
              </p>
              <div className="mt-3">
                <EmptyState
                  description={
                    session?.role !== "LEARNER" && !learnerId
                      ? "Choose a learner above to see free start times."
                      : "Try another date or learner to see available times."
                  }
                  title={
                    session?.role !== "LEARNER" && !learnerId ? "Select a learner" : "No free times"
                  }
                />
              </div>
            </div>
          )}

          {timeOptions.length && !selectedStart ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
              <span className="font-medium text-slate-800">2. Instructor &amp; 3. Vehicle:</span>{" "}
              Choose a start time above to see available instructors and Car / Scooter vehicles.
            </div>
          ) : null}

          {selectedStart ? (
            <fieldset>
              <legend className="text-sm font-medium text-slate-800">
                2. Instructor free at {formatTimeIST(selectedStart)} IST
              </legend>
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                {instructorOptions.map((option) => {
                  const isSelected = selectedInstructorId === option.instructorId;
                  return (
                    <label
                      className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 focus-within:ring-2 focus-within:ring-primary ${
                        isSelected
                          ? "border-primary bg-indigo-50"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      }`}
                      key={option.instructorId}
                    >
                      <input
                        checked={isSelected}
                        className="size-4 accent-primary"
                        name="instructor"
                        onChange={() => handleSelectInstructor(option.instructorId)}
                        type="radio"
                        value={option.instructorId}
                      />
                      <span>
                        <span className="block text-sm font-medium text-slate-900">
                          {option.instructorName}
                        </span>
                        {option.detail ? (
                          <span className="block text-xs text-slate-600">{option.detail}</span>
                        ) : null}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ) : null}

          {selectedStart && !selectedInstructorId ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
              <span className="font-medium text-slate-800">3. Vehicle:</span> Pick an instructor
              above to choose a vehicle (Car or Scooter).
            </div>
          ) : null}

          {selectedInstructorId ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-800">3. Vehicle</span>
                {selectedVehicleLabel ? (
                  <span className="text-sm font-medium text-slate-900 tabular-nums">
                    {selectedVehicleLabel}
                  </span>
                ) : null}
              </div>
              {isOverrideMode ? (
                <div className="flex flex-wrap gap-2">
                  {(["ALL", "CAR", "SCOOTER"] as const).map((kind) => {
                    const active = vehicleTypeFilter === kind;
                    const label = kind === "ALL" ? "All vehicles" : VEHICLE_TYPE_LABEL[kind];
                    return (
                      <button
                        aria-pressed={active}
                        className={`min-h-9 rounded-lg border px-3 text-xs font-medium transition-colors ${
                          active
                            ? "border-primary bg-primary text-white"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                        key={kind}
                        onClick={() => handleSelectVehicleTypeFilter(kind)}
                        type="button"
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              ) : null}
              {vehicleOptions.length ? (
                <div className="max-w-sm">
                  <Select
                    aria-label="Vehicle"
                    label="Choose vehicle"
                    onChange={(event) => {
                      setSelectedVehicleId(event.target.value);
                      setError(null);
                      setOverlapBanner(null);
                    }}
                    value={selectedVehicleId}
                  >
                    {vehicleOptions.map((option) => (
                      <option key={option.vehicleId} value={option.vehicleId}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </div>
              ) : (
                <p className="text-sm text-slate-600">No free vehicles for this filter.</p>
              )}
            </div>
          ) : null}

          {error ? (
            <ErrorBanner
              message={error.message}
              onDismiss={() => setError(null)}
              title={error.title}
            />
          ) : null}
          {overlapBanner ? (
            <ErrorBanner
              message={overlapBanner}
              onDismiss={() => setOverlapBanner(null)}
              title="409 Lesson overlap — cannot double-book"
            />
          ) : null}

          <div className="flex justify-end pt-2">
            <Button
              disabled={!selectedBookingTarget || (session?.role !== "LEARNER" && !learnerId)}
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
            {dayLessons.map((lesson) => {
              const lessonVehicle = vehiclesById[lesson.vehicleId];
              const vehicleTypeText = lessonVehicle
                ? `${VEHICLE_TYPE_LABEL[lessonVehicle.type]} · `
                : "";
              return (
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
                      {lesson.instructorName} · {vehicleTypeText}
                      {lesson.vehicleRegistration} · {formatLessonProgressLabel(lesson)}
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
                        <Button
                          onClick={() => {
                            setCancelError(null);
                            setCancelTarget(lesson);
                          }}
                          size="small"
                          variant="danger"
                        >
                          Cancel
                        </Button>
                      </>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-600">No lessons booked for this date yet.</p>
        )}
      </Card>

      <CancelLessonDialog
        error={cancelError}
        isLoading={busyLessonId === cancelTarget?.id}
        lesson={cancelTarget}
        onCancel={() => {
          setCancelError(null);
          setCancelTarget(null);
        }}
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
                title={moveErrorTitle}
              />
            ) : null}
            <Input
              hint="24-hour IST format (for 7:30 pm enter 19:30; 7:30 am tomorrow is 20-12-2026 07:30)"
              label="New date and time (IST)"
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
