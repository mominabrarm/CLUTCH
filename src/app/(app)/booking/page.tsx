"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import {
  bookLesson,
  cancelLesson,
  getAuthMe,
  getAvailability,
  getInstructors,
  getLearner,
  getLearners,
  getLessons,
  getSchoolProfile,
  getVehicles,
  moveLesson,
  type AuthSession,
  type AvailabilityResponse,
  type Instructor,
  type LearnerDetail,
  type LearnerSummary,
  type Lesson,
  type OverlapSuggestion,
  type SchoolSchedule,
  type Vehicle,
} from "@/lib/api-client";
import {
  CancelLessonDialog,
  formatEndClockHHMM,
  getLessonDurationMinutes,
  parseOverlapSuggestions,
  renderOverlapErrorMessage,
  validateDurationInput,
} from "@/components/lesson-board";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { Toast } from "@/components/ui/toast";
import { useLiveEvents, type LiveEventType } from "@/lib/use-live-events";
import { isBusinessRefusalCode } from "@/lib/format-error";
import {
  formatDateIST,
  formatDateInputIST,
  formatDateTimeInputIST,
  formatLessonProgressLabel,
  formatSchoolToastPrefix,
  formatTimeIST,
  formatVehicleLabel,
  formatWorkHoursLabel,
  getIstDayRange,
  toIstIsoFromDateTimeInput,
} from "@/lib/format";
import { getBookingDateError, pickupAddressSchema } from "@/lib/validation";

const DEFAULT_SCHEDULE: SchoolSchedule = {
  openTime: "06:00",
  closeTime: "20:00",
  slotStepMinutes: 15,
};

const QUICK_DURATIONS = [30, 45, 60] as const;

const BOOKING_EVENT_TYPES: readonly LiveEventType[] = [
  "lesson.booked",
  "lesson.moved",
  "lesson.cancelled",
  "lesson.completed",
  "lesson.no_show",
  "lesson.rolled_back",
  "vehicle.status_changed",
];

const GENDER_LABEL: Record<Instructor["gender"], string> = {
  FEMALE: "Female",
  MALE: "Male",
  OTHER: "Other",
};

const VEHICLE_TYPE_LABEL: Record<Vehicle["type"], string> = {
  CAR: "Car",
  SCOOTER: "Scooter",
};

function formatHhmmLabel(hhmm: string): string {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!match) return hhmm;
  const hour24 = Number(match[1]);
  const minute = match[2];
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute} ${period}`;
}

function getIstTimeHHMM(isoString: string): string {
  const formatted = formatDateTimeInputIST(isoString);
  return formatted.split("T")[1] ?? "";
}

function isFiveMinuteTime(hhmm: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!match) return false;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59 && minute % 5 === 0;
}

function isLearnerPassed(learner: LearnerSummary): boolean {
  return (
    learner.activeEnrollment?.status === "PASSED" ||
    (learner.status === "ACTIVE" && !learner.activeEnrollment)
  );
}

function getDefaultDuration(detail: LearnerDetail | null, trialMode: boolean): number {
  if (!detail) return 45;
  const eligible = detail.enrollments.find(
    (enrollment) =>
      enrollment.status === "ACTIVE" ||
      enrollment.status === "COURSE_DONE" ||
      enrollment.status === "FAILED"
  );
  if (trialMode || detail.status === "PROSPECT" || !eligible) {
    return detail.vehicleType === "SCOOTER" ? 30 : 45;
  }
  return eligible.lessonMinutes ?? (detail.vehicleType === "SCOOTER" ? 30 : 45);
}

function BookingContent() {
  const searchParams = useSearchParams();
  const initialLearnerId = searchParams.get("learnerId") ?? "";
  const initialTrial = searchParams.get("trial") === "1";

  const [session, setSession] = useState<AuthSession | null>(null);
  const [schoolName, setSchoolName] = useState<string | undefined>(undefined);
  const [schoolSchedule, setSchoolSchedule] = useState<SchoolSchedule>(DEFAULT_SCHEDULE);
  const [learners, setLearners] = useState<LearnerSummary[]>([]);
  const [selectedLearnerDetail, setSelectedLearnerDetail] = useState<LearnerDetail | null>(null);
  const [instructorsById, setInstructorsById] = useState<Record<string, Instructor>>({});
  const [vehiclesById, setVehiclesById] = useState<Record<string, Vehicle>>({});
  const [learnerId, setLearnerId] = useState(initialLearnerId);
  const [learnerSearch, setLearnerSearch] = useState("");
  const [isLearnerMenuOpen, setIsLearnerMenuOpen] = useState(false);
  const [date, setDate] = useState(formatDateInputIST(new Date()));
  const [startTime, setStartTime] = useState("");
  const [durationInput, setDurationInput] = useState("45");
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [isCheckingAvailability, setIsCheckingAvailability] = useState(false);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [dayLessons, setDayLessons] = useState<Lesson[]>([]);
  const [selectedInstructorId, setSelectedInstructorId] = useState("");
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [femaleOnly, setFemaleOnly] = useState(false);
  const [allowAnySelection, setAllowAnySelection] = useState(false);
  const [vehicleTypeFilter, setVehicleTypeFilter] = useState<"ALL" | Vehicle["type"]>("ALL");
  const [pickupAddress, setPickupAddress] = useState("");
  const [pickupError, setPickupError] = useState<string | undefined>(undefined);
  const [isTrial, setIsTrial] = useState(initialTrial);
  const [isLoading, setIsLoading] = useState(true);
  const [isBooking, setIsBooking] = useState(false);
  const [busyLessonId, setBusyLessonId] = useState<string | null>(null);
  const [error, setError] = useState<{
    code?: string;
    isBusinessRefusal?: boolean;
    title?: string;
    message: string;
  } | null>(null);
  const [overlapBanner, setOverlapBanner] = useState<{
    message: ReactNode;
    suggestions: OverlapSuggestion[];
  } | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Lesson | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelErrorCode, setCancelErrorCode] = useState<string | undefined>(undefined);
  const [moveTarget, setMoveTarget] = useState<Lesson | null>(null);
  const [moveStartsAt, setMoveStartsAt] = useState("");
  const [moveDuration, setMoveDuration] = useState("45");
  const [moveError, setMoveError] = useState<ReactNode | null>(null);
  const [moveErrorCode, setMoveErrorCode] = useState<string | undefined>(undefined);
  const [moveErrorTitle, setMoveErrorTitle] = useState("Unable to move lesson");

  const learnerReqIdRef = useRef(0);
  const availabilityReqIdRef = useRef(0);
  const pendingSelectionRef = useRef<{ instructorId: string; vehicleId: string } | null>(null);
  const learnerPickerRef = useRef<HTMLDivElement | null>(null);
  const learnerInputRef = useRef<HTMLInputElement | null>(null);

  const isStaffOrOwner = session?.role === "OWNER" || session?.role === "STAFF";
  const isOverrideMode = allowAnySelection && isStaffOrOwner;
  const activeLearnerId = session?.role === "LEARNER" ? (session.learnerId ?? "") : learnerId;

  const dateError = useMemo(
    () => (date ? (getBookingDateError(date) ?? undefined) : "Choose a lesson date."),
    [date]
  );
  const durationCheck = useMemo(() => validateDurationInput(durationInput), [durationInput]);
  const startTimeError = useMemo(() => {
    if (!startTime) return undefined;
    if (!isFiveMinuteTime(startTime)) return "Start time must be in 5-minute steps.";
    return undefined;
  }, [startTime]);

  const endTimeLabel = useMemo(() => {
    if (!startTime || !/^\d{2}:\d{2}$/.test(startTime)) return null;
    const parsed = Number(durationInput);
    return formatEndClockHHMM(startTime, parsed);
  }, [durationInput, startTime]);

  const eligibleLearners = useMemo(
    () => learners.filter((learner) => !isLearnerPassed(learner)),
    [learners]
  );

  const selectedLearnerSummary = useMemo(
    () => eligibleLearners.find((learner) => learner.id === activeLearnerId),
    [activeLearnerId, eligibleLearners]
  );

  const isSelectedProspect =
    (selectedLearnerDetail?.status ?? selectedLearnerSummary?.status) === "PROSPECT";

  const selectedLearnerDisplay = selectedLearnerSummary
    ? `${selectedLearnerSummary.name} · ${selectedLearnerSummary.phone}`
    : "";

  const filteredLearners = useMemo(() => {
    const query =
      learnerSearch === selectedLearnerDisplay ? "" : learnerSearch.trim().toLowerCase();
    if (!query) return eligibleLearners;
    return eligibleLearners.filter(
      (learner) => learner.name.toLowerCase().includes(query) || learner.phone.includes(query)
    );
  }, [eligibleLearners, learnerSearch, selectedLearnerDisplay]);

  const topMatchingLearners = useMemo(() => filteredLearners.slice(0, 8), [filteredLearners]);

  const freeInstructorIds = useMemo(
    () => new Set((availability?.instructors ?? []).map((instructor) => instructor.id)),
    [availability]
  );

  const freeVehicleIds = useMemo(
    () => new Set((availability?.vehicles ?? []).map((vehicle) => vehicle.id)),
    [availability]
  );

  const instructorOptions = useMemo(() => {
    if (!startTime || startTimeError || durationCheck.error) return [];
    if (isOverrideMode) {
      return Object.values(instructorsById)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((instructor) => {
          let availabilityText = "";
          if (availability) {
            if (instructor.status === "ON_LEAVE") {
              availabilityText = " · On leave";
            } else if (freeInstructorIds.has(instructor.id)) {
              availabilityText = " · Free";
            } else {
              availabilityText = " · Busy or outside work hours";
            }
          }
          return {
            instructorId: instructor.id,
            instructorName: instructor.name,
            detail: `${GENDER_LABEL[instructor.gender]} · ${formatWorkHoursLabel(instructor.workStart, instructor.workEnd)}${availabilityText}`,
          };
        });
    }

    return (availability?.instructors ?? []).map((instructor) => ({
      instructorId: instructor.id,
      instructorName: instructor.name,
      detail: `${GENDER_LABEL[instructor.gender]} · ${formatWorkHoursLabel(instructor.workStart, instructor.workEnd)}`,
    }));
  }, [
    availability,
    durationCheck.error,
    freeInstructorIds,
    instructorsById,
    isOverrideMode,
    startTime,
    startTimeError,
  ]);

  const vehicleOptions = useMemo(() => {
    if (!startTime || startTimeError || durationCheck.error) return [];
    if (isOverrideMode) {
      return Object.values(vehiclesById)
        .filter((vehicle) => vehicleTypeFilter === "ALL" || vehicle.type === vehicleTypeFilter)
        .sort((a, b) => a.registration.localeCompare(b.registration))
        .map((vehicle) => {
          const statusNote =
            vehicle.status === "AVAILABLE"
              ? availability && !freeVehicleIds.has(vehicle.id)
                ? " (busy)"
                : ""
              : ` (${vehicle.status.replaceAll("_", " ").toLowerCase()})`;
          return {
            vehicleId: vehicle.id,
            label: `${VEHICLE_TYPE_LABEL[vehicle.type]} · ${formatVehicleLabel(vehicle.vehicleName, vehicle.makeModel)} (${vehicle.registration})${statusNote}`,
          };
        });
    }

    return (availability?.vehicles ?? []).map((vehicle) => ({
      vehicleId: vehicle.id,
      label: `${VEHICLE_TYPE_LABEL[vehicle.type]} · ${formatVehicleLabel(vehicle.vehicleName, vehicle.makeModel)} (${vehicle.registration})`,
    }));
  }, [
    availability,
    durationCheck.error,
    freeVehicleIds,
    isOverrideMode,
    startTime,
    startTimeError,
    vehicleTypeFilter,
    vehiclesById,
  ]);

  const selectedVehicleLabel = useMemo(
    () => vehicleOptions.find((option) => option.vehicleId === selectedVehicleId)?.label ?? "",
    [selectedVehicleId, vehicleOptions]
  );

  const canBookWindow = useMemo(() => {
    if (!activeLearnerId || !date || !startTime || startTimeError) return false;
    if (durationCheck.error || durationCheck.minutes === undefined) return false;
    if (!selectedInstructorId || !selectedVehicleId) return false;
    if (isOverrideMode) return true;
    return (
      !isCheckingAvailability &&
      Boolean(availability) &&
      !availability?.reason &&
      freeInstructorIds.has(selectedInstructorId) &&
      freeVehicleIds.has(selectedVehicleId)
    );
  }, [
    activeLearnerId,
    availability,
    date,
    durationCheck,
    freeInstructorIds,
    freeVehicleIds,
    isCheckingAvailability,
    isOverrideMode,
    selectedInstructorId,
    selectedVehicleId,
    startTime,
    startTimeError,
  ]);

  useEffect(() => {
    let isMounted = true;

    async function loadBookingPage() {
      setIsLoading(true);
      setError(null);
      const sessionResult = await getAuthMe();
      if (!isMounted) return;
      if ("error" in sessionResult) {
        setError({ title: "Session issue", message: sessionResult.error.error.message });
        setIsLoading(false);
        return;
      }

      setSession(sessionResult.data);
      const selfLearnerId = sessionResult.data.learnerId;
      const [scheduleResult, instructorsResult, vehiclesResult, learnersResult, selfLearnerResult] =
        await Promise.all([
          getSchoolProfile(),
          getInstructors(),
          getVehicles(),
          sessionResult.data.role !== "LEARNER" ? getLearners() : Promise.resolve(null),
          sessionResult.data.role === "LEARNER" && selfLearnerId
            ? getLearner(selfLearnerId)
            : Promise.resolve(null),
        ]);
      if (!isMounted) return;

      if ("data" in scheduleResult) {
        setSchoolSchedule(scheduleResult.data);
        setSchoolName(scheduleResult.data.name);
      }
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
          const items = learnersResult.data.items;
          setLearners(items);
          if (initialLearnerId) {
            const matched = items.find((item) => item.id === initialLearnerId);
            if (matched && !isLearnerPassed(matched)) {
              setLearnerSearch(`${matched.name} · ${matched.phone}`);
            } else {
              setLearnerId("");
            }
          }
        }
      } else {
        setLearnerId(selfLearnerId ?? "");
        if (selfLearnerResult && "data" in selfLearnerResult) {
          setLearners([selfLearnerResult.data]);
          setSelectedLearnerDetail(selfLearnerResult.data);
          setFemaleOnly(selfLearnerResult.data.prefersWomanInstructor);
          setPickupAddress(selfLearnerResult.data.pickupAddress ?? "");
          setDurationInput(
            String(
              getDefaultDuration(
                selfLearnerResult.data,
                selfLearnerResult.data.status === "PROSPECT"
              )
            )
          );
        }
      }
      setIsLoading(false);
    }

    loadBookingPage();
    return () => {
      isMounted = false;
    };
  }, [initialLearnerId]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        learnerPickerRef.current &&
        event.target instanceof Node &&
        !learnerPickerRef.current.contains(event.target)
      ) {
        setIsLearnerMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    if (!session || session.role === "LEARNER") return;
    if (!learnerId) {
      setSelectedLearnerDetail(null);
      setIsTrial(false);
      return;
    }

    const requestId = ++learnerReqIdRef.current;
    async function loadSelectedLearner() {
      const result = await getLearner(learnerId);
      if (requestId !== learnerReqIdRef.current) return;
      if ("data" in result) {
        const isProspect = result.data.status === "PROSPECT";
        setIsTrial(isProspect);
        setSelectedLearnerDetail(result.data);
        setFemaleOnly(result.data.prefersWomanInstructor);
        setPickupAddress(result.data.pickupAddress ?? "");
        setPickupError(undefined);
        setDurationInput(String(getDefaultDuration(result.data, isProspect)));
      }
    }

    loadSelectedLearner();
    // Prefill duration and trial mode when switching learners.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learnerId, session]);

  const loadDayLessons = useCallback(async () => {
    if (!session || !date) return;
    const dayRange = getIstDayRange(date);
    const lessonsResult = await getLessons({
      from: dayRange.from,
      to: dayRange.to,
      learnerId: activeLearnerId || undefined,
    });
    if ("data" in lessonsResult) {
      setDayLessons(lessonsResult.data.items);
    }
  }, [activeLearnerId, date, session]);

  useEffect(() => {
    loadDayLessons();
  }, [loadDayLessons]);

  const fetchAvailability = useCallback(
    async (silent = false) => {
      if (
        !session ||
        !activeLearnerId ||
        !date ||
        !startTime ||
        startTimeError ||
        durationCheck.error ||
        durationCheck.minutes === undefined
      ) {
        availabilityReqIdRef.current += 1;
        setAvailability(null);
        setAvailabilityError(null);
        setIsCheckingAvailability(false);
        return;
      }

      const requestId = ++availabilityReqIdRef.current;
      if (!silent) {
        setIsCheckingAvailability(true);
        setAvailabilityError(null);
      }

      const startsAtIso = toIstIsoFromDateTimeInput(`${date}T${startTime}`);
      const result = await getAvailability({
        learnerId: activeLearnerId,
        startsAt: startsAtIso,
        durationMinutes: durationCheck.minutes,
        femaleOnly: isStaffOrOwner ? femaleOnly : undefined,
      });
      if (requestId !== availabilityReqIdRef.current) return;

      if (!silent) {
        setIsCheckingAvailability(false);
      }
      if ("error" in result) {
        if (!silent) {
          setAvailability(null);
          setAvailabilityError(result.error.error.message);
        }
        return;
      }

      const data = result.data;
      setAvailability(data);

      const pending = pendingSelectionRef.current;
      pendingSelectionRef.current = null;

      if (isOverrideMode) {
        const matchingVehicles = Object.values(vehiclesById)
          .filter((vehicle) => vehicleTypeFilter === "ALL" || vehicle.type === vehicleTypeFilter)
          .sort((a, b) => a.registration.localeCompare(b.registration));
        const freeSet = new Set(data.vehicles.map((vehicle) => vehicle.id));
        setSelectedInstructorId((current) => {
          if (pending && instructorsById[pending.instructorId]) return pending.instructorId;
          if (current && instructorsById[current]) return current;
          return data.instructors[0]?.id ?? "";
        });
        setSelectedVehicleId((current) => {
          if (pending && matchingVehicles.some((vehicle) => vehicle.id === pending.vehicleId)) {
            return pending.vehicleId;
          }
          if (current && matchingVehicles.some((vehicle) => vehicle.id === current)) return current;
          const firstFree = matchingVehicles.find((vehicle) => freeSet.has(vehicle.id));
          return firstFree?.id ?? matchingVehicles[0]?.id ?? "";
        });
        return;
      }

      setSelectedInstructorId((current) => {
        if (pending && data.instructors.some((item) => item.id === pending.instructorId)) {
          return pending.instructorId;
        }
        if (current && data.instructors.some((item) => item.id === current)) return current;
        return "";
      });

      setSelectedVehicleId((current) => {
        if (pending && data.vehicles.some((item) => item.id === pending.vehicleId)) {
          return pending.vehicleId;
        }
        if (current && data.vehicles.some((item) => item.id === current)) return current;
        return data.vehicles[0]?.id ?? "";
      });
    },
    [
      activeLearnerId,
      date,
      durationCheck.error,
      durationCheck.minutes,
      femaleOnly,
      instructorsById,
      isOverrideMode,
      isStaffOrOwner,
      session,
      startTime,
      startTimeError,
      vehicleTypeFilter,
      vehiclesById,
    ]
  );

  useEffect(() => {
    fetchAvailability();
  }, [fetchAvailability]);

  const refreshBookingLive = useCallback(
    async (includeVehicles = false) => {
      if (includeVehicles) {
        const vehiclesResult = await getVehicles();
        if ("data" in vehiclesResult) {
          setVehiclesById(
            Object.fromEntries(vehiclesResult.data.items.map((item) => [item.id, item]))
          );
        }
      }
      await Promise.all([loadDayLessons(), fetchAvailability(true)]);
    },
    [fetchAvailability, loadDayLessons]
  );

  useLiveEvents(
    BOOKING_EVENT_TYPES,
    (event) => {
      refreshBookingLive(event.type === "vehicle.status_changed");
    },
    () => {
      refreshBookingLive(true);
    }
  );

  async function handleBookSuggestion(suggestion: OverlapSuggestion) {
    if (!activeLearnerId) {
      setError({ title: "Check your booking details", message: "Choose a learner." });
      return;
    }
    if (!date || dateError) {
      setError({ title: "Check your booking details", message: dateError ?? "Choose a date." });
      return;
    }
    if (durationCheck.error || durationCheck.minutes === undefined) {
      setError({
        title: "Check your booking details",
        message: durationCheck.error ?? "Enter a valid duration.",
      });
      return;
    }
    const pickupCheck = pickupAddressSchema.safeParse(pickupAddress);
    if (!pickupCheck.success) {
      const msg = pickupCheck.error.issues[0]?.message ?? "Enter a valid pickup address.";
      setPickupError(msg);
      setError({ title: "Check your booking details", message: msg });
      return;
    }

    setError(null);
    setOverlapBanner(null);
    setSuccessMessage(null);
    setIsBooking(true);
    const result = await bookLesson({
      learnerId: activeLearnerId,
      instructorId: suggestion.instructorId,
      vehicleId: suggestion.vehicleId,
      startsAt: suggestion.startsAt,
      durationMinutes: durationCheck.minutes,
      pickupAddress: pickupCheck.data,
      isTrial: isSelectedProspect ? (session?.role === "LEARNER" ? true : isTrial) : false,
      allowAnyInstructorGender:
        isStaffOrOwner && selectedLearnerDetail?.prefersWomanInstructor && !femaleOnly,
    });
    setIsBooking(false);

    if ("error" in result) {
      const apiError = result.error.error;
      if (apiError.code === "LESSON_OVERLAP") {
        setOverlapBanner({
          message: renderOverlapErrorMessage(apiError, {
            instructorName: suggestion.instructorName,
            vehicleName: suggestion.vehicleName,
            vehicleRegistration: suggestion.vehicleRegistration,
            learnerName:
              selectedLearnerDetail?.name ?? selectedLearnerSummary?.name ?? session?.name,
          }),
          suggestions: parseOverlapSuggestions(apiError),
        });
        return;
      }
      setError({
        code: apiError.code,
        isBusinessRefusal:
          isBusinessRefusalCode(apiError.code) || apiError.code === "VALIDATION_FAILED",
        title: "Unable to book lesson",
        message: apiError.message,
      });
      return;
    }

    const prefix = formatSchoolToastPrefix(schoolName);
    setSuccessMessage(
      result.data.isExtra
        ? `${prefix}: extra lesson booked for ${formatTimeIST(result.data.startsAt)} with ${result.data.instructorName} in ${formatVehicleLabel(result.data.vehicleName, result.data.makeModel)} (charge ${result.data.chargeAmount}).`
        : `${prefix}: lesson booked for ${formatTimeIST(result.data.startsAt)} with ${result.data.instructorName} in ${formatVehicleLabel(result.data.vehicleName, result.data.makeModel)}.`
    );
    setStartTime("");
    setSelectedInstructorId("");
    setSelectedVehicleId("");
    setAvailability(null);
    await loadDayLessons();
  }

  function handleApplySuggestion(suggestion: OverlapSuggestion) {
    pendingSelectionRef.current = {
      instructorId: suggestion.instructorId,
      vehicleId: suggestion.vehicleId,
    };
    setStartTime(getIstTimeHHMM(suggestion.startsAt));
    setSelectedInstructorId(suggestion.instructorId);
    setSelectedVehicleId(suggestion.vehicleId);
    setError(null);
    setOverlapBanner(null);
  }

  function handleSelectVehicleTypeFilter(nextFilter: "ALL" | Vehicle["type"]) {
    setVehicleTypeFilter(nextFilter);
    setError(null);
    setOverlapBanner(null);
    const matching = Object.values(vehiclesById)
      .filter((vehicle) => nextFilter === "ALL" || vehicle.type === nextFilter)
      .sort((a, b) => a.registration.localeCompare(b.registration));
    setSelectedVehicleId((current) =>
      current && matching.some((vehicle) => vehicle.id === current)
        ? current
        : (matching[0]?.id ?? "")
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setOverlapBanner(null);
    setSuccessMessage(null);

    if (!activeLearnerId) {
      setError({ title: "Check your booking details", message: "Choose a learner." });
      return;
    }
    if (!date || dateError) {
      setError({ title: "Check your booking details", message: dateError ?? "Choose a date." });
      return;
    }
    const pickupCheck = pickupAddressSchema.safeParse(pickupAddress);
    if (!pickupCheck.success) {
      const msg = pickupCheck.error.issues[0]?.message ?? "Enter a valid pickup address.";
      setPickupError(msg);
      setError({ title: "Check your booking details", message: msg });
      return;
    }
    if (!startTime) {
      setError({ title: "Check your booking details", message: "Choose a start time." });
      return;
    }
    if (startTimeError) {
      setError({ title: "Check your booking details", message: startTimeError });
      return;
    }
    if (durationCheck.error || durationCheck.minutes === undefined) {
      setError({
        title: "Check your booking details",
        message: durationCheck.error ?? "Enter a valid duration.",
      });
      return;
    }
    if (!selectedInstructorId) {
      setError({ title: "Check your booking details", message: "Choose an instructor." });
      return;
    }
    if (!selectedVehicleId) {
      setError({ title: "Check your booking details", message: "Choose a vehicle." });
      return;
    }

    const startsAtIso = toIstIsoFromDateTimeInput(`${date}T${startTime}`);
    const instructorName =
      instructorsById[selectedInstructorId]?.name ??
      availability?.instructors.find((item) => item.id === selectedInstructorId)?.name;
    const selectedVehicleObj =
      vehiclesById[selectedVehicleId] ??
      availability?.vehicles.find((item) => item.id === selectedVehicleId);
    const vehicleName = selectedVehicleObj?.vehicleName;
    const vehicleRegistration = selectedVehicleObj?.registration;

    setIsBooking(true);
    const result = await bookLesson({
      learnerId: activeLearnerId,
      instructorId: selectedInstructorId,
      vehicleId: selectedVehicleId,
      startsAt: startsAtIso,
      durationMinutes: durationCheck.minutes,
      pickupAddress: pickupCheck.data,
      isTrial: isSelectedProspect ? (session?.role === "LEARNER" ? true : isTrial) : false,
      allowAnyInstructorGender:
        isStaffOrOwner && selectedLearnerDetail?.prefersWomanInstructor && !femaleOnly,
    });
    setIsBooking(false);

    if ("error" in result) {
      const apiError = result.error.error;
      if (apiError.code === "LESSON_OVERLAP") {
        setOverlapBanner({
          message: renderOverlapErrorMessage(apiError, {
            instructorName,
            vehicleName,
            vehicleRegistration,
            learnerName:
              selectedLearnerDetail?.name ?? selectedLearnerSummary?.name ?? session?.name,
          }),
          suggestions: parseOverlapSuggestions(apiError),
        });
        return;
      }
      setError({
        code: apiError.code,
        isBusinessRefusal:
          isBusinessRefusalCode(apiError.code) || apiError.code === "VALIDATION_FAILED",
        title: "Unable to book lesson",
        message: apiError.message,
      });
      return;
    }

    const prefix = formatSchoolToastPrefix(schoolName);
    setSuccessMessage(
      result.data.isExtra
        ? `${prefix}: extra lesson booked (charge ${result.data.chargeAmount}).`
        : `${prefix}: lesson booked for ${formatTimeIST(result.data.startsAt)} with ${result.data.instructorName} in ${formatVehicleLabel(result.data.vehicleName, result.data.makeModel)}.`
    );
    setStartTime("");
    setSelectedInstructorId("");
    setSelectedVehicleId("");
    setAvailability(null);
    await loadDayLessons();
  }

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    setCancelError(null);
    setCancelErrorCode(undefined);
    setBusyLessonId(cancelTarget.id);
    const result = await cancelLesson(cancelTarget.id);
    setBusyLessonId(null);
    if ("error" in result) {
      setCancelErrorCode(result.error.error.code);
      setCancelError(result.error.error.message);
      return;
    }
    const prefix = formatSchoolToastPrefix(schoolName);
    const statusMsg =
      result.data.status === "CANCELLED_FREE"
        ? `${prefix}: lesson cancelled — credit returned and slot freed.`
        : `${prefix}: late cancellation — credit used and slot freed.`;
    setCancelTarget(null);
    setSuccessMessage(statusMsg);
    await Promise.all([loadDayLessons(), fetchAvailability()]);
  }

  async function handleMoveSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!moveTarget) return;
    setMoveError(null);
    setMoveErrorCode(undefined);
    if (!moveStartsAt) {
      setMoveErrorTitle("Check the new time");
      setMoveError("Choose a new lesson date and time.");
      return;
    }
    const moveDurationCheck = validateDurationInput(moveDuration);
    if (moveDurationCheck.error || moveDurationCheck.minutes === undefined) {
      setMoveErrorTitle("Check the duration");
      setMoveError(moveDurationCheck.error ?? "Enter a valid duration.");
      return;
    }

    setBusyLessonId(moveTarget.id);
    const result = await moveLesson(moveTarget.id, {
      startsAt: toIstIsoFromDateTimeInput(moveStartsAt),
      durationMinutes: moveDurationCheck.minutes,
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
    setMoveTarget(null);
    setSuccessMessage(
      `${prefix}: your ${formatTimeIST(result.data.startsAt)} lesson moved to ${formatVehicleLabel(result.data.vehicleName, result.data.makeModel)}.`
    );
    await Promise.all([loadDayLessons(), fetchAvailability()]);
  }

  if (isLoading) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <Spinner label="Loading booking screen" />
      </div>
    );
  }

  const parsedDate = date ? new Date(`${date}T00:00:00+05:30`) : new Date();
  const formattedSelectedDate = formatDateIST(parsedDate);
  const showAvailabilityNotice =
    Boolean(availability?.reason) && !isOverrideMode && !isCheckingAvailability;
  const readyToQueryAvailability =
    Boolean(activeLearnerId) &&
    Boolean(date) &&
    Boolean(startTime) &&
    !startTimeError &&
    !durationCheck.error;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        description="Choose a learner, date, start time, and lesson length. Move or cancel scheduled lessons below."
        title="Booking"
      />

      {successMessage ? (
        <Toast
          message={successMessage}
          onDismiss={() => setSuccessMessage(null)}
          variant="success"
        />
      ) : null}

      <Card>
        <form className="space-y-5" noValidate onSubmit={handleSubmit}>
          <div className="grid gap-4 sm:grid-cols-2">
            {session?.role !== "LEARNER" ? (
              <div className="relative" ref={learnerPickerRef}>
                <label
                  className="block text-sm font-medium text-[#111827]"
                  htmlFor="booking-learner-search"
                >
                  Learner
                </label>
                <div className="relative mt-1.5">
                  <input
                    aria-autocomplete="list"
                    aria-controls="booking-learner-listbox"
                    aria-expanded={isLearnerMenuOpen}
                    autoComplete="off"
                    className="h-11 w-full rounded-lg border border-[#E5E7EB] bg-white pl-3 pr-10 text-sm text-[#111111] placeholder:text-[#4B5563] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732] focus-visible:ring-offset-1"
                    id="booking-learner-search"
                    onChange={(event) => {
                      const value = event.target.value;
                      setLearnerSearch(value);
                      setIsLearnerMenuOpen(true);
                      if (learnerId) {
                        setLearnerId("");
                        setSelectedLearnerDetail(null);
                        setIsTrial(false);
                        setSelectedInstructorId("");
                        setSelectedVehicleId("");
                        setAvailability(null);
                        setError(null);
                        setOverlapBanner(null);
                      }
                    }}
                    onFocus={() => setIsLearnerMenuOpen(true)}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        setIsLearnerMenuOpen(false);
                      }
                    }}
                    placeholder="Search learner by name or phone"
                    ref={learnerInputRef}
                    role="combobox"
                    type="text"
                    value={learnerSearch}
                  />
                  {learnerSearch ? (
                    <button
                      aria-label="Clear learner selection"
                      className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-[#4B5563] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]"
                      onClick={() => {
                        setLearnerId("");
                        setLearnerSearch("");
                        setSelectedLearnerDetail(null);
                        setIsTrial(false);
                        setSelectedInstructorId("");
                        setSelectedVehicleId("");
                        setAvailability(null);
                        setError(null);
                        setOverlapBanner(null);
                        setIsLearnerMenuOpen(true);
                        learnerInputRef.current?.focus();
                      }}
                      type="button"
                    >
                      <X aria-hidden="true" className="size-4" />
                    </button>
                  ) : null}
                </div>

                {isLearnerMenuOpen ? (
                  <div
                    className="absolute z-30 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border border-[#E5E7EB] bg-white py-1 shadow-lg"
                    id="booking-learner-listbox"
                  >
                    {topMatchingLearners.length ? (
                      <ul role="listbox">
                        {topMatchingLearners.map((learner) => {
                          const isSelected = learner.id === learnerId;
                          return (
                            <li key={learner.id}>
                              <button
                                aria-selected={isSelected}
                                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-[#F8F9FB] focus-visible:bg-[#F8F9FB] focus-visible:outline-none ${
                                  isSelected ? "bg-[#FDF2EE]" : ""
                                }`}
                                onClick={() => {
                                  setLearnerId(learner.id);
                                  setLearnerSearch(`${learner.name} · ${learner.phone}`);
                                  setIsLearnerMenuOpen(false);
                                  setIsTrial(learner.status === "PROSPECT");
                                  setSelectedInstructorId("");
                                  setSelectedVehicleId("");
                                  setAvailability(null);
                                  setError(null);
                                  setOverlapBanner(null);
                                }}
                                onMouseDown={(event) => event.preventDefault()}
                                role="option"
                                type="button"
                              >
                                <span className="min-w-0">
                                  <span className="block truncate font-medium text-[#111111]">
                                    {learner.name}
                                  </span>
                                  <span className="block truncate text-xs text-[#4B5563] tabular-nums">
                                    {learner.phone}
                                    {learner.activeEnrollment
                                      ? ` · ${learner.activeEnrollment.courseName}`
                                      : " · Trial prospect"}
                                  </span>
                                </span>
                                <StatusBadge status={learner.status} />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="px-3 py-2.5 text-sm text-[#4B5563]">No matching learners.</p>
                    )}
                    {filteredLearners.length > 8 ? (
                      <p className="border-t border-slate-100 px-3 py-1.5 text-xs text-[#4B5563]">
                        Showing top 8 of {filteredLearners.length} matches. Keep typing to narrow.
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : (
              <div>
                <p className="text-sm font-medium text-[#111827]">Learner</p>
                <p className="mt-2 text-sm text-[#374151]">{session.name}</p>
              </div>
            )}

            <Input
              error={dateError}
              label="Lesson date (IST)"
              min={formatDateInputIST(new Date())}
              onChange={(event) => {
                setDate(event.target.value);
                setSelectedInstructorId("");
                setSelectedVehicleId("");
                setError(null);
                setOverlapBanner(null);
              }}
              type="date"
              value={date}
            />
          </div>

          {selectedLearnerSummary ? (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] px-3 py-2 text-xs text-[#374151]">
              <StatusBadge status={selectedLearnerSummary.status} />
              {selectedLearnerSummary.activeEnrollment ? (
                <span className="tabular-nums">
                  {selectedLearnerSummary.activeEnrollment.courseName} · Lesson{" "}
                  {Math.max(
                    0,
                    selectedLearnerSummary.activeEnrollment.lessonCount -
                      selectedLearnerSummary.activeEnrollment.lessonsRemaining
                  )}{" "}
                  of {selectedLearnerSummary.activeEnrollment.lessonCount} (
                  {selectedLearnerSummary.activeEnrollment.lessonsRemaining} left)
                </span>
              ) : (
                <span>No active course — trial lesson applies</span>
              )}
              {selectedLearnerDetail?.prefersWomanInstructor ? (
                <Badge variant="neutral">Prefers woman instructor</Badge>
              ) : null}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              error={startTimeError}
              hint={`Open ${formatHhmmLabel(schoolSchedule.openTime)} – ${formatHhmmLabel(schoolSchedule.closeTime)} IST, in 5-minute steps`}
              label="Start time (IST)"
              max={schoolSchedule.closeTime}
              min={schoolSchedule.openTime}
              onChange={(event) => {
                setStartTime(event.target.value);
                setError(null);
                setOverlapBanner(null);
              }}
              step={300}
              type="time"
              value={startTime}
            />

            <div className="space-y-2">
              <Input
                error={durationCheck.error}
                label="Duration (minutes)"
                max={120}
                min={20}
                onChange={(event) => {
                  setDurationInput(event.target.value);
                  setError(null);
                  setOverlapBanner(null);
                }}
                step={5}
                type="number"
                value={durationInput}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick durations">
                  {QUICK_DURATIONS.map((minutes) => {
                    const active = durationInput === String(minutes);
                    return (
                      <button
                        aria-pressed={active}
                        className={`min-h-8 rounded-md border px-2.5 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732] ${
                          active
                            ? "border-[#E45732] bg-[#E45732] text-white"
                            : "border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F8F9FB]"
                        }`}
                        key={minutes}
                        onClick={() => {
                          setDurationInput(String(minutes));
                          setError(null);
                          setOverlapBanner(null);
                        }}
                        type="button"
                      >
                        {minutes} min
                      </button>
                    );
                  })}
                </div>
                {endTimeLabel && !durationCheck.error ? (
                  <p className="text-xs font-medium text-[#374151] tabular-nums">
                    Ends at {endTimeLabel}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              error={pickupError}
              label="Pickup address"
              onChange={(event) => {
                setPickupAddress(event.target.value);
                setPickupError(undefined);
              }}
              placeholder="5–120 characters, e.g. Paud Road, Kothrud"
              required
              value={pickupAddress}
            />
            {isStaffOrOwner ? (
              <div className="flex flex-col justify-end gap-2 pb-1">
                {isSelectedProspect ? (
                  <label className="flex min-h-9 items-center gap-2.5 text-sm text-[#111827]">
                    <input
                      checked={isTrial}
                      className="size-4 accent-primary"
                      onChange={(event) => {
                        const nextTrial = event.target.checked;
                        setIsTrial(nextTrial);
                        setDurationInput(
                          String(getDefaultDuration(selectedLearnerDetail, nextTrial))
                        );
                      }}
                      type="checkbox"
                    />
                    Book as trial lesson
                  </label>
                ) : null}
                <label className="flex min-h-9 items-center gap-2.5 text-xs text-[#374151]">
                  <input
                    checked={femaleOnly}
                    className="size-4 accent-primary"
                    onChange={(event) => {
                      setFemaleOnly(event.target.checked);
                      setSelectedInstructorId("");
                      setError(null);
                      setOverlapBanner(null);
                    }}
                    type="checkbox"
                  />
                  Female instructors only
                  {selectedLearnerDetail?.prefersWomanInstructor ? " (learner preference)" : ""}
                </label>
                <label className="flex min-h-9 items-center gap-2.5 text-xs text-[#374151]">
                  <input
                    checked={allowAnySelection}
                    className="size-4 accent-primary"
                    onChange={(event) => {
                      setAllowAnySelection(event.target.checked);
                      setError(null);
                      setOverlapBanner(null);
                    }}
                    type="checkbox"
                  />
                  Choose instructor, car and time myself
                </label>
              </div>
            ) : null}
          </div>

          {!activeLearnerId && session?.role !== "LEARNER" ? (
            <div className="rounded-lg border border-dashed border-[#E5E7EB] bg-[#F8F9FB] px-3 py-2.5 text-sm text-[#4B5563]">
              Choose a learner, start time, and duration to check free instructors and vehicles.
            </div>
          ) : !startTime ? (
            <div className="rounded-lg border border-dashed border-[#E5E7EB] bg-[#F8F9FB] px-3 py-2.5 text-sm text-[#4B5563]">
              Enter a start time to see free instructors and auto-select a vehicle.
            </div>
          ) : isCheckingAvailability ? (
            <div className="flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] px-3 py-3 text-sm text-[#374151]">
              <Spinner label="Checking availability" />
            </div>
          ) : availabilityError ? (
            <ErrorBanner
              message={availabilityError}
              onDismiss={() => setAvailabilityError(null)}
              title="Unable to check availability"
            />
          ) : readyToQueryAvailability && showAvailabilityNotice ? (
            <div className="space-y-3 rounded-lg border border-amber-200 border-l-4 border-l-amber-500 bg-amber-50 p-4 text-amber-900">
              <p className="text-sm font-medium">{availability?.reason}</p>
              {availability?.suggestions && availability.suggestions.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-amber-800">Try one of these open times:</p>
                  <div className="flex flex-wrap gap-2">
                    {availability.suggestions.map((suggestion) => (
                      <button
                        className="min-h-9 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-[#111111] transition-colors hover:border-[#E45732] hover:bg-[#FDF2EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732] tabular-nums"
                        key={`${suggestion.startsAt}-${suggestion.instructorId}-${suggestion.vehicleId}`}
                        onClick={() => handleApplySuggestion(suggestion)}
                        type="button"
                      >
                        <span className="block">
                          {formatTimeIST(suggestion.startsAt)} · {suggestion.instructorName} ·{" "}
                          {formatVehicleLabel(
                            suggestion.vehicleName ?? suggestion.vehicleRegistration,
                            suggestion.makeModel
                          )}
                        </span>
                        <span className="block text-xs font-normal text-[#4B5563]">
                          {suggestion.vehicleRegistration}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : readyToQueryAvailability ? (
            <div className="space-y-5">
              <fieldset>
                <legend className="text-sm font-medium text-[#111827]">
                  Free instructors
                  {endTimeLabel
                    ? ` (${formatHhmmLabel(startTime)} – ${formatHhmmLabel(endTimeLabel)})`
                    : ""}
                </legend>
                {instructorOptions.length > 0 ? (
                  <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                    {instructorOptions.map((option) => {
                      const isSelected = selectedInstructorId === option.instructorId;
                      return (
                        <label
                          className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#E45732] ${
                            isSelected
                              ? "border-[#E45732] bg-[#FDF2EE]"
                              : "border-[#E5E7EB] bg-white hover:bg-[#F8F9FB]"
                          }`}
                          key={option.instructorId}
                        >
                          <input
                            checked={isSelected}
                            className="size-4 accent-primary"
                            name="instructor"
                            onChange={() => {
                              setSelectedInstructorId(option.instructorId);
                              setError(null);
                              setOverlapBanner(null);
                            }}
                            type="radio"
                            value={option.instructorId}
                          />
                          <span>
                            <span className="block text-sm font-medium text-[#111111]">
                              {option.instructorName}
                            </span>
                            <span className="block text-xs text-[#4B5563]">{option.detail}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-[#4B5563]">No free instructors for this time.</p>
                )}
              </fieldset>

              <div className="space-y-3">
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
                              ? "border-[#E45732] bg-[#E45732] text-white"
                              : "border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F8F9FB]"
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

                {vehicleOptions.length > 0 ? (
                  (() => {
                    const selectedVehicle =
                      vehiclesById[selectedVehicleId] ??
                      availability?.vehicles.find((item) => item.id === selectedVehicleId);
                    return (
                      <div className="max-w-sm">
                        <Select
                          hint={
                            isOverrideMode
                              ? undefined
                              : "Auto-selected from available vehicles — you can change it."
                          }
                          label="Vehicle"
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
                        {selectedVehicle ? (
                          <div className="mt-1.5 rounded-md border border-[#E5E7EB] bg-[#F8F9FB] px-3 py-1.5">
                            <p className="text-xs font-medium text-[#111111]">
                              {formatVehicleLabel(
                                selectedVehicle.vehicleName,
                                selectedVehicle.makeModel
                              )}
                            </p>
                            <p className="text-xs text-[#4B5563] tabular-nums">
                              {selectedVehicle.registration}
                            </p>
                          </div>
                        ) : null}
                        {selectedVehicleLabel ? (
                          <p className="sr-only">{selectedVehicleLabel}</p>
                        ) : null}
                      </div>
                    );
                  })()
                ) : (
                  <p className="text-sm text-[#4B5563]">No free vehicles for this time.</p>
                )}
              </div>
            </div>
          ) : null}

          {error ? (
            <ErrorBanner
              code={error.code}
              message={error.message}
              onDismiss={() => setError(null)}
              title={error.title}
              tone={error.isBusinessRefusal ? "warning" : undefined}
            />
          ) : null}
          {overlapBanner ? (
            <div className="space-y-3">
              <ErrorBanner
                code="LESSON_OVERLAP"
                message={overlapBanner.message}
                onDismiss={() => setOverlapBanner(null)}
                title="This time is already booked"
              />
              {overlapBanner.suggestions.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#374151]">
                    Click an open alternative to book right away:
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {overlapBanner.suggestions.map((suggestion) => (
                      <button
                        className="min-h-10 rounded-lg border border-indigo-300 bg-[#FDF2EE] px-3 py-1.5 text-left text-xs font-medium text-indigo-950 transition-colors hover:border-[#E45732] hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732] disabled:opacity-60 tabular-nums"
                        disabled={isBooking}
                        key={`${suggestion.startsAt}-${suggestion.instructorId}-${suggestion.vehicleId}`}
                        onClick={() => handleBookSuggestion(suggestion)}
                        type="button"
                      >
                        <span className="block">
                          Book {formatTimeIST(suggestion.startsAt)} · {suggestion.instructorName} ·{" "}
                          {formatVehicleLabel(
                            suggestion.vehicleName ?? suggestion.vehicleRegistration,
                            suggestion.makeModel
                          )}
                        </span>
                        <span className="block text-xs font-normal text-indigo-800">
                          {suggestion.vehicleRegistration}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="flex justify-end pt-2">
            <Button disabled={!canBookWindow} isLoading={isBooking} type="submit">
              {isTrial && isStaffOrOwner && isSelectedProspect
                ? "Book trial lesson"
                : "Book lesson"}
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#111111]">
            Scheduled lessons on {formattedSelectedDate}
          </h2>
          <Badge variant="neutral">{dayLessons.length}</Badge>
        </div>
        {dayLessons.length ? (
          <ul className="mt-4 divide-y divide-[#E5E7EB]">
            {dayLessons.map((lesson) => {
              const lessonVehicle = vehiclesById[lesson.vehicleId];
              const vehicleTypeText = lessonVehicle
                ? `${VEHICLE_TYPE_LABEL[lessonVehicle.type]} · `
                : "";
              const durationMins = getLessonDurationMinutes(lesson);
              return (
                <li
                  className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                  key={lesson.id}
                >
                  <div>
                    <p className="font-medium text-[#111111] tabular-nums">
                      {formatTimeIST(lesson.startsAt)} – {formatTimeIST(lesson.endsAt)} (
                      {durationMins} min) · {lesson.learnerName}
                    </p>
                    <p className="mt-0.5 text-xs text-[#4B5563]">
                      {lesson.instructorName} · {vehicleTypeText}
                      {formatVehicleLabel(lesson.vehicleName, lesson.makeModel)} ·{" "}
                      {formatLessonProgressLabel(lesson)}
                      {lesson.isTrial && lesson.lessonNumber !== null ? " · Trial" : ""}
                    </p>
                    <p className="text-xs text-[#4B5563] tabular-nums">
                      {lesson.vehicleRegistration}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={lesson.status} />
                    {lesson.status === "SCHEDULED" ? (
                      <>
                        <Button
                          onClick={() => {
                            setMoveError(null);
                            setMoveErrorCode(undefined);
                            setMoveStartsAt(formatDateTimeInputIST(lesson.startsAt));
                            setMoveDuration(String(durationMins));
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
                      </>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-[#4B5563]">No lessons booked for this date yet.</p>
        )}
      </Card>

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
        onConfirm={handleConfirmCancel}
      />

      <Modal isOpen={Boolean(moveTarget)} onClose={() => setMoveTarget(null)} title="Move lesson">
        {moveTarget ? (
          <form className="space-y-4" noValidate onSubmit={handleMoveSubmit}>
            <p className="text-sm text-[#4B5563]">
              Moving a lesson requires at least 3 hours notice before its current start time.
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
              label="New date and time (IST)"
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
    </div>
  );
}

export default function BookingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-64 items-center justify-center">
          <Spinner label="Loading booking screen" />
        </div>
      }
    >
      <BookingContent />
    </Suspense>
  );
}
