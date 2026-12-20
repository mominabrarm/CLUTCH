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
import Link from "next/link";
import {
  cancelLesson,
  getAuthMe,
  getInvoices,
  getLearner,
  getLessons,
  getProgressNotes,
  getPublicSchoolProfile,
  moveLesson,
  signEnrollment,
  uploadLearnerDocuments,
  type Invoice,
  type LearnerDetail,
  type Lesson,
  type ProgressNote,
  type PublicSchoolProfile,
} from "@/lib/api-client";
import { DocumentChecklistCard } from "@/components/document-checklist";
import { CancelLessonDialog, renderOverlapErrorMessage } from "@/components/lesson-board";
import { SignaturePad } from "@/components/signature-pad";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Spinner } from "@/components/ui/spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { Toast } from "@/components/ui/toast";
import { useLiveEvents, useLiveToast, type LiveEventType } from "@/lib/use-live-events";
import { formatErrorTitle } from "@/lib/format-error";
import {
  addDaysToDate,
  addMonthsToDate,
  formatDateIST,
  formatDateInputIST,
  formatDateTimeIST,
  formatDateTimeInputIST,
  formatLessonProgressLabel,
  formatRupees,
  formatSchoolToastPrefix,
  formatTimeIST,
  formatVehicleLabel,
  toIstIsoFromDateTimeInput,
} from "@/lib/format";

const MY_LESSONS_EVENT_TYPES: readonly LiveEventType[] = [
  "lesson.booked",
  "lesson.moved",
  "lesson.cancelled",
  "lesson.completed",
  "lesson.no_show",
  "progress_note.added",
  "vehicle.status_changed",
  "licence_test.booked",
  "licence_test.result",
  "invoice.issued",
  "payment.recorded",
];

export default function MyLessonsPage() {
  const showToast = useLiveToast();
  const suppressLocalEventUntilRef = useRef(0);
  const schoolNameRef = useRef<string | undefined>(undefined);
  const [schoolProfile, setSchoolProfile] = useState<PublicSchoolProfile | null>(null);
  const [learner, setLearner] = useState<LearnerDetail | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [notes, setNotes] = useState<ProgressNote[]>([]);
  const [isReady, setIsReady] = useState(false);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyLessonId, setBusyLessonId] = useState<string | null>(null);
  const [welcomeBanner, setWelcomeBanner] = useState<string | null>(null);
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Lesson | null>(null);
  const [moveTarget, setMoveTarget] = useState<Lesson | null>(null);
  const [moveStartsAt, setMoveStartsAt] = useState("");
  const [moveError, setMoveError] = useState<{ code?: string; message: ReactNode } | null>(null);
  const [isDocumentsOpen, setIsDocumentsOpen] = useState(false);
  const [isSignOpen, setIsSignOpen] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSigning, setIsSigning] = useState(false);

  const loadWorkspace = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoading(true);
      setError(null);
    }

    const [sessionResult, schoolResult] = await Promise.all([
      getAuthMe(),
      getPublicSchoolProfile(),
    ]);
    if ("data" in schoolResult) {
      schoolNameRef.current = schoolResult.data.name;
      setSchoolProfile(schoolResult.data);
    }

    if ("error" in sessionResult) {
      if (!silent) {
        setError({
          code: sessionResult.error.error.code,
          message: sessionResult.error.error.message,
        });
        setIsLoading(false);
      }
      return;
    }

    const learnerId = sessionResult.data.learnerId;
    if (!learnerId) {
      if (!silent) {
        setError({ message: "No learner profile is linked to this account." });
        setIsLoading(false);
      }
      return;
    }

    const from = addDaysToDate(new Date(), -7).toISOString();
    const to = addDaysToDate(new Date(), 30).toISOString();

    const [learnerResult, lessonsResult, notesResult, invoicesResult] = await Promise.all([
      getLearner(learnerId),
      getLessons({ learnerId, from, to }),
      getProgressNotes(learnerId),
      getInvoices({ learnerId }),
    ]);

    if ("error" in learnerResult) {
      if (!silent) {
        setError({
          code: learnerResult.error.error.code,
          message: learnerResult.error.error.message,
        });
      }
    } else {
      setLearner(learnerResult.data);
    }

    if ("data" in lessonsResult) {
      setLessons(lessonsResult.data.items);
    }

    if ("data" in notesResult) {
      setNotes(notesResult.data.items);
      setIsReady(notesResult.data.isReady);
    }

    if ("data" in invoicesResult) {
      setInvoices(invoicesResult.data.items);
    }

    if (!silent) {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const stored = window.sessionStorage.getItem("clutch_signup_welcome");
    if (stored) {
      setWelcomeBanner(stored);
      window.sessionStorage.removeItem("clutch_signup_welcome");
      return;
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get("welcome") === "1") {
      setWelcomeBanner(
        "Welcome to FirstGear! The front desk will call you to confirm your course."
      );
    }
  }, []);

  useLiveEvents(
    MY_LESSONS_EVENT_TYPES,
    (event) => {
      loadWorkspace(true);
      if (Date.now() < suppressLocalEventUntilRef.current) return;
      const isBreakdown =
        event.type === "vehicle.status_changed" &&
        event.message.toLowerCase().includes("broke down");
      showToast(
        `${formatSchoolToastPrefix(schoolNameRef.current)}: ${event.message}`,
        isBreakdown ? "error" : "info"
      );
    },
    () => {
      loadWorkspace(true);
    }
  );

  const tomorrowDateKey = useMemo(() => formatDateInputIST(addDaysToDate(new Date(), 1)), []);

  const tomorrowLessons = useMemo(
    () =>
      lessons.filter(
        (lesson) =>
          lesson.status === "SCHEDULED" && formatDateInputIST(lesson.startsAt) === tomorrowDateKey
      ),
    [lessons, tomorrowDateKey]
  );

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    setError(null);
    setBusyLessonId(cancelTarget.id);
    suppressLocalEventUntilRef.current = Date.now() + 2_000;
    const result = await cancelLesson(cancelTarget.id);
    setBusyLessonId(null);
    if ("error" in result) {
      setError({
        code: result.error.error.code,
        message: result.error.error.message,
      });
      return;
    }
    const prefix = formatSchoolToastPrefix(schoolProfile?.name);
    const timeLabel = formatTimeIST(cancelTarget.startsAt);
    const statusText =
      result.data.status === "CANCELLED_FREE"
        ? `${prefix}: your ${timeLabel} lesson was cancelled — credit returned.`
        : `${prefix}: late cancellation for ${timeLabel} — credit stays used.`;
    setCancelTarget(null);
    setSuccess(statusText);
    await loadWorkspace();
  }

  async function handleMoveSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!moveTarget) return;
    setMoveError(null);
    if (!moveStartsAt) {
      setMoveError({ message: "Choose a new lesson date and time." });
      return;
    }
    setBusyLessonId(moveTarget.id);
    suppressLocalEventUntilRef.current = Date.now() + 2_000;
    const result = await moveLesson(moveTarget.id, {
      startsAt: toIstIsoFromDateTimeInput(moveStartsAt),
    });
    setBusyLessonId(null);
    if ("error" in result) {
      setMoveError({
        code: result.error.error.code,
        message: renderOverlapErrorMessage(result.error.error, {
          instructorName: moveTarget.instructorName,
          vehicleName: moveTarget.vehicleName,
          vehicleRegistration: moveTarget.vehicleRegistration,
          learnerName: moveTarget.learnerName,
        }),
      });
      return;
    }
    const prefix = formatSchoolToastPrefix(schoolProfile?.name);
    setMoveTarget(null);
    setSuccess(
      `${prefix}: your ${formatTimeIST(result.data.startsAt)} lesson moved to ${formatVehicleLabel(result.data.vehicleName, result.data.makeModel)}.`
    );
    await loadWorkspace();
  }

  async function handleUploadDocuments(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!learner) return;
    setUploadError(null);
    const rawData = new FormData(event.currentTarget);
    const payload = new FormData();
    const docTypes = new Set(["image/jpeg", "image/png", "application/pdf"]);
    const photoTypes = new Set(["image/jpeg", "image/png"]);
    const maxBytes = 2 * 1024 * 1024;
    const checks: Array<{ key: string; label: string; allowed: Set<string> }> = [
      { key: "idProof", label: "ID proof", allowed: docTypes },
      { key: "addressProof", label: "Address proof", allowed: docTypes },
      { key: "photo", label: "Photo", allowed: photoTypes },
    ];
    let count = 0;
    for (const check of checks) {
      const value = rawData.get(check.key);
      if (value instanceof File && value.size > 0) {
        if (value.size > maxBytes) {
          setUploadError(`${check.label} must be 2 MB or smaller.`);
          return;
        }
        if (!check.allowed.has(value.type)) {
          setUploadError(
            check.key === "photo"
              ? `${check.label} must be a JPG or PNG image.`
              : `${check.label} must be a JPG, PNG, or PDF file.`
          );
          return;
        }
        payload.set(check.key, value);
        count += 1;
      }
    }
    if (count === 0) {
      setUploadError("Choose at least one document to upload.");
      return;
    }
    setIsUploading(true);
    const result = await uploadLearnerDocuments(learner.id, payload);
    setIsUploading(false);
    if ("error" in result) {
      setUploadError(result.error.error.message);
      return;
    }
    setLearner(result.data);
    setIsDocumentsOpen(false);
    setSuccess("Documents uploaded.");
  }

  async function handleSaveSignature(dataUrl: string) {
    const targetEnrollment = learner?.activeEnrollment ?? learner?.enrollments[0];
    if (!targetEnrollment) return;
    setError(null);
    setIsSigning(true);
    const result = await signEnrollment(targetEnrollment.id, { signatureDataUrl: dataUrl });
    setIsSigning(false);
    if ("error" in result) {
      setError({
        code: result.error.error.code,
        message: result.error.error.message,
      });
      return;
    }
    setIsSignOpen(false);
    setSuccess("Enrollment signature saved.");
    await loadWorkspace(true);
  }

  if (isLoading) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <Spinner label="Loading your lessons" />
      </div>
    );
  }

  const activeEnrollment = learner?.activeEnrollment ?? learner?.enrollments[0];
  const lessonsUsed = activeEnrollment
    ? Math.max(0, activeEnrollment.lessonCount - activeEnrollment.lessonsRemaining)
    : 0;
  const llrIssueDate = learner?.llrIssueDate ?? null;
  const eligibleFrom = llrIssueDate ? addDaysToDate(llrIssueDate, 30) : null;
  const expiresOn = llrIssueDate ? addMonthsToDate(llrIssueDate, 6) : null;

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              className="inline-flex min-h-11 items-center rounded-lg border border-[#E5E7EB] bg-white px-4 text-sm font-medium text-[#374151] hover:bg-[#F8F9FB]"
              href="/practice-test"
            >
              Practice test
            </Link>
            <Link
              className="inline-flex min-h-11 items-center rounded-lg bg-[#E45732] px-4 text-sm font-medium text-white hover:bg-[#E45732]-dark"
              href="/booking"
            >
              {learner?.status === "PROSPECT" ? "Book trial lesson" : "Book lesson"}
            </Link>
          </div>
        }
        description={
          schoolProfile
            ? `Your school: ${schoolProfile.name} · ${schoolProfile.phone}`
            : "Upcoming lessons, progress readiness, bills, and learner's licence window."
        }
        title="My lessons"
      />

      {welcomeBanner ? (
        <div
          className="flex items-start justify-between gap-3 rounded-lg border border-emerald-200 border-l-4 border-l-emerald-600 bg-emerald-50 p-4 text-sm text-emerald-950"
          role="status"
        >
          <p className="font-medium">{welcomeBanner}</p>
          <button
            aria-label="Dismiss welcome message"
            className="rounded px-2 py-0.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100"
            onClick={() => setWelcomeBanner(null)}
            type="button"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {learner?.status === "PROSPECT" && !welcomeBanner ? (
        <div className="rounded-lg border border-[#F6CFC3] border-l-4 border-l-primary bg-[#FDF2EE]/70 p-4 text-sm text-[#111827]">
          Welcome to {formatSchoolToastPrefix(schoolProfile?.name)}! The front desk will call you to
          confirm your course. Meanwhile, you can{" "}
          <Link className="font-semibold text-[#E45732] underline" href="/booking">
            book a trial lesson
          </Link>
          .
        </div>
      ) : null}

      {error ? (
        <ErrorBanner code={error.code} message={error.message} onDismiss={() => setError(null)} />
      ) : null}
      {success ? (
        <Toast message={success} onDismiss={() => setSuccess(null)} variant="success" />
      ) : null}

      {tomorrowLessons.length ? (
        <Card className="border-l-4 border-l-indigo-600 bg-[#FDF2EE]/50">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#111111]">
              Tomorrow&apos;s lessons reminder
            </h2>
            <Badge variant="primary">{tomorrowLessons.length} scheduled</Badge>
          </div>
          <ul className="mt-3 space-y-2">
            {tomorrowLessons.map((lesson) => (
              <li
                className="flex flex-col justify-between gap-1 rounded-md border border-[#F6CFC3] bg-white px-3 py-2.5 text-sm sm:flex-row sm:items-center"
                key={lesson.id}
              >
                <span className="font-semibold text-[#111111] tabular-nums">
                  {formatTimeIST(lesson.startsAt)} – {formatTimeIST(lesson.endsAt)}
                </span>
                <span className="text-[#374151]">
                  {lesson.instructorName} ·{" "}
                  {formatVehicleLabel(lesson.vehicleName, lesson.makeModel)}
                  <span className="block text-xs text-[#4B5563] tabular-nums sm:text-right">
                    {lesson.vehicleRegistration}
                    {lesson.pickupAddress ? ` · Pickup: ${lesson.pickupAddress}` : ""}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-[13px] font-medium text-[#4B5563]">Course progress</p>
          <p className="mt-1.5 text-xl font-semibold text-[#111111] tabular-nums">
            {activeEnrollment
              ? `Lesson ${lessonsUsed} of ${activeEnrollment.lessonCount}`
              : "No active course"}
          </p>
          <p className="mt-1 text-xs text-[#4B5563] tabular-nums">
            {activeEnrollment
              ? `${activeEnrollment.lessonsRemaining} lessons remaining`
              : "Trial or prospect"}
          </p>
        </Card>
        <Card>
          <p className="text-[13px] font-medium text-[#4B5563]">Test readiness</p>
          <div className="mt-2">
            <Badge variant={isReady ? "success" : "neutral"}>
              {isReady ? "Ready for test" : "Not ready"}
            </Badge>
          </div>
          <p className="mt-2 text-xs text-[#4B5563]">Last 3 ratings all 4 or higher</p>
        </Card>
        <Card>
          <p className="text-[13px] font-medium text-[#4B5563]">Bills and dues</p>
          <p className="mt-1.5 text-xl font-semibold text-[#111111] tabular-nums">
            {formatRupees(learner?.dues ?? "0.00")}
          </p>
          <p className="mt-1 text-xs">
            <Link className="font-medium text-[#E45732] hover:underline" href="/my-invoices">
              View {invoices.length} invoice{invoices.length === 1 ? "" : "s"}
            </Link>
          </p>
        </Card>
        <Card>
          <p className="text-[13px] font-medium text-[#4B5563]">Learner&apos;s licence</p>
          {llrIssueDate && eligibleFrom && expiresOn ? (
            <dl className="mt-1.5 space-y-1 text-xs text-[#374151] tabular-nums">
              <div className="flex justify-between gap-2">
                <dt className="text-[#4B5563]">LLR issued</dt>
                <dd className="font-medium text-[#111111]">{formatDateIST(llrIssueDate)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#4B5563]">Eligible from</dt>
                <dd className="font-medium text-[#111111]">{formatDateIST(eligibleFrom)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#4B5563]">Expires on</dt>
                <dd className="font-medium text-[#111111]">{formatDateIST(expiresOn)}</dd>
              </div>
            </dl>
          ) : (
            <p className="mt-2 text-xs text-[#4B5563]">LLR date not on file yet.</p>
          )}
        </Card>
      </div>

      {learner ? (
        <DocumentChecklistCard
          checklist={learner.documentChecklist}
          documents={learner.documents}
          onSignClick={activeEnrollment ? () => setIsSignOpen(true) : undefined}
          onUploadClick={() => {
            setUploadError(null);
            setIsDocumentsOpen(true);
          }}
          signatureDataUrl={
            learner.enrollments.find((enr) => enr.signatureDataUrl)?.signatureDataUrl ?? null
          }
          signedAt={learner.enrollments.find((enr) => enr.signedAt)?.signedAt ?? null}
        />
      ) : null}

      <Card>
        <h2 className="text-base font-semibold text-[#111111]">Upcoming and recent lessons</h2>
        {lessons.length ? (
          <ul className="mt-4 divide-y divide-[#E5E7EB]">
            {lessons.map((lesson) => (
              <li
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                key={lesson.id}
              >
                <div>
                  <p className="font-medium text-[#111111] tabular-nums">
                    {formatDateTimeIST(lesson.startsAt)} – {formatTimeIST(lesson.endsAt)}
                  </p>
                  <p className="mt-0.5 text-xs text-[#4B5563]">
                    {lesson.instructorName} ·{" "}
                    {formatVehicleLabel(lesson.vehicleName, lesson.makeModel)} ·{" "}
                    {formatLessonProgressLabel(lesson)}
                  </p>
                  <p className="text-xs text-[#4B5563] tabular-nums">
                    {lesson.vehicleRegistration}
                  </p>
                  {lesson.pickupAddress ? (
                    <p className="mt-0.5 text-xs text-[#4B5563]">Pickup: {lesson.pickupAddress}</p>
                  ) : null}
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
          <div className="mt-4">
            <EmptyState
              description="Book a free slot to schedule your next driving lesson."
              title="No lessons scheduled"
            />
          </div>
        )}
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#111111]">Instructor progress notes</h2>
          <Badge variant={isReady ? "success" : "neutral"}>
            {isReady ? "Ready for test" : "In progress"}
          </Badge>
        </div>
        {notes.length ? (
          <ul className="mt-4 divide-y divide-[#E5E7EB]">
            {notes.map((note) => (
              <li className="py-3" key={note.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <time className="text-xs text-[#4B5563] tabular-nums">
                    {formatDateTimeIST(note.createdAt)}
                  </time>
                  <Badge variant="primary">Rating {note.rating}/5</Badge>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {note.skills.map((skill) => (
                    <Badge key={skill} variant="neutral">
                      {skill}
                    </Badge>
                  ))}
                </div>
                {note.comment ? (
                  <p className="mt-2 text-sm text-[#111827]">{note.comment}</p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-4">
            <EmptyState
              description="Notes from your instructor will appear here after completed lessons."
              title="No progress notes yet"
            />
          </div>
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
            <p className="text-sm text-[#4B5563]">
              Lessons can be moved at least 3 hours before the scheduled start time.
            </p>
            {moveError ? (
              <ErrorBanner
                code={moveError.code}
                message={moveError.message}
                onDismiss={() => setMoveError(null)}
                title={moveError.code ? formatErrorTitle(moveError.code) : "Unable to move lesson"}
                tone={moveError.code === "VALIDATION_FAILED" ? "warning" : undefined}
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
      <Modal
        isOpen={isDocumentsOpen}
        onClose={() => setIsDocumentsOpen(false)}
        title="Upload your documents"
      >
        <form className="space-y-4" onSubmit={handleUploadDocuments}>
          <p className="text-xs text-[#4B5563]">
            JPG, PNG, or PDF up to 2 MB each. You can upload one document at a time. Originals are
            verified at the RTO.
          </p>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">ID proof</span>
            <input
              accept="image/jpeg,image/png,.pdf"
              className="block min-h-11 w-full rounded-lg border border-[#E5E7EB] bg-white p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]"
              name="idProof"
              type="file"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">Address proof</span>
            <input
              accept="image/jpeg,image/png,.pdf"
              className="block min-h-11 w-full rounded-lg border border-[#E5E7EB] bg-white p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]"
              name="addressProof"
              type="file"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">Photo</span>
            <input
              accept="image/jpeg,image/png"
              className="block min-h-11 w-full rounded-lg border border-[#E5E7EB] bg-white p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]"
              name="photo"
              type="file"
            />
          </label>
          {uploadError ? <ErrorBanner message={uploadError} tone="warning" /> : null}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button onClick={() => setIsDocumentsOpen(false)} variant="secondary">
              Cancel
            </Button>
            <Button isLoading={isUploading} type="submit">
              Upload
            </Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={isSignOpen} onClose={() => setIsSignOpen(false)} title="Sign enrollment">
        <SignaturePad
          isSaving={isSigning}
          onCancel={() => setIsSignOpen(false)}
          onSave={handleSaveSignature}
        />
      </Modal>
    </div>
  );
}
