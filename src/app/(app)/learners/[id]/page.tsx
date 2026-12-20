"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import { z } from "zod";
import {
  bookLicenceTest,
  convertLearner,
  createShareLink,
  getAuthMe,
  getCourses,
  getInvoices,
  getLearner,
  getVehicles,
  offerNextCourseEnquiry,
  recordLicenceTestResult,
  updateLearner,
  uploadLearnerDocuments,
  type AuthSession,
  type Course,
  type Invoice,
  type LearnerDetail,
  type TestResult,
  type Vehicle,
} from "@/lib/api-client";
import { DocumentChecklistCard } from "@/components/document-checklist";
import {
  getDateOfBirthError,
  llrNumberSchema,
  optionalDateOfBirthSchema,
  optionalLlrIssueDateSchema,
  pickupAddressSchema,
} from "@/lib/validation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { PageHeader } from "@/components/ui/page-header";
import { Spinner } from "@/components/ui/spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, type TableColumn } from "@/components/ui/table";
import { Toast } from "@/components/ui/toast";
import { formatErrorTitle } from "@/lib/format-error";
import { useLiveEvents, type LiveEventType } from "@/lib/use-live-events";
import {
  addDaysToDate,
  addMonthsToDate,
  buildWhatsAppUrl,
  formatDateIST,
  formatDateInputIST,
  formatDateTimeIST,
  formatEnumLabel,
  formatLessonProgressLabel,
  formatRupees,
  formatVehicleLabel,
  toIstIsoFromDateInput,
} from "@/lib/format";
import { LearnerModals } from "./learner-modals";

const LEARNER_DETAIL_EVENT_TYPES: readonly LiveEventType[] = [
  "learner.converted",
  "lesson.booked",
  "lesson.moved",
  "lesson.cancelled",
  "lesson.completed",
  "lesson.no_show",
  "lesson.rolled_back",
  "progress_note.added",
  "licence_test.booked",
  "licence_test.result",
  "invoice.issued",
  "payment.recorded",
];

const convertSchema = z.object({ courseId: z.string().min(1, "Choose a course.") });
const ALLOWED_DOC_MIMES = new Set(["image/jpeg", "image/png", "application/pdf"]);
const ALLOWED_PHOTO_MIMES = new Set(["image/jpeg", "image/png"]);
const MAX_DOC_BYTES = 2 * 1024 * 1024;
const licenceTestSchema = z.object({
  enrollmentId: z.string().min(1, "Choose an enrollment."),
  testDate: z.string().min(1, "Choose a test date."),
  vehicleId: z.string().optional(),
});

function formatTestErrorMessage(
  code: string,
  fallbackMessage: string,
  learner: LearnerDetail,
  selectedDate: string
): string {
  const llrText = learner.llrIssueDate ? formatDateIST(learner.llrIssueDate) : null;
  const eligibleFromText = learner.llrIssueDate
    ? formatDateIST(addDaysToDate(learner.llrIssueDate, 30))
    : null;
  const expiryText = learner.llrIssueDate
    ? formatDateIST(addMonthsToDate(learner.llrIssueDate, 6))
    : null;
  const selectedText = selectedDate ? formatDateIST(toIstIsoFromDateInput(selectedDate)) : "";

  if (code === "NO_LLR_ON_FILE") {
    return "No learner's licence (LLR) is on file for this learner. Record their LLR issue date before booking a test.";
  }
  if (code === "LICENCE_NOT_ELIGIBLE" && llrText && eligibleFromText) {
    return `Test date ${selectedText} is before the 30-day wait. LLR was issued on ${llrText}; eligible from ${eligibleFromText}.`;
  }
  if (code === "LICENCE_EXPIRED" && llrText && expiryText) {
    return `Learner's licence expired on ${expiryText} (6 months from LLR issue on ${llrText}). Cannot book for ${selectedText}.`;
  }
  if (code === "BALANCE_DUE") {
    return `Outstanding balance of ${formatRupees(learner.dues)} must be cleared before booking a licence test.`;
  }
  return fallbackMessage;
}

export default function LearnerDetailPage() {
  const params = useParams<{ id: string }>();
  const learnerId = params.id;
  const [session, setSession] = useState<AuthSession | null>(null);
  const [learner, setLearner] = useState<LearnerDetail | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testError, setTestError] = useState<{ code: string; message: string } | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [offerNextCourse, setOfferNextCourse] = useState(false);
  const [isConvertOpen, setIsConvertOpen] = useState(false);
  const [isDocumentsOpen, setIsDocumentsOpen] = useState(false);
  const [isTestOpen, setIsTestOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editPickup, setEditPickup] = useState("");
  const [editDob, setEditDob] = useState("");
  const [editLlrNumber, setEditLlrNumber] = useState("");
  const [editLlrIssueDate, setEditLlrIssueDate] = useState("");
  const [editFieldErrors, setEditFieldErrors] = useState<{
    pickupAddress?: string;
    dateOfBirth?: string;
    llrNumber?: string;
    llrIssueDate?: string;
  }>({});
  const [convertedPassword, setConvertedPassword] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [testEnrollmentId, setTestEnrollmentId] = useState("");
  const [testDate, setTestDate] = useState("");
  const [testVehicleId, setTestVehicleId] = useState("");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const loadLearner = useCallback(
    async (silent = false) => {
      if (!silent) {
        setIsLoading(true);
        setError(null);
      }
      const [sessionResult, learnerResult, courseResult, vehicleResult, invoiceResult] =
        await Promise.all([
          getAuthMe(),
          getLearner(learnerId),
          getCourses(),
          getVehicles(),
          getInvoices({ learnerId }),
        ]);

      if ("data" in sessionResult) setSession(sessionResult.data);

      if ("error" in learnerResult) {
        if (!silent) {
          setLearner(null);
          setError(learnerResult.error.error.message);
        }
      } else {
        setLearner(learnerResult.data);
      }

      if ("data" in courseResult) setCourses(courseResult.data.items);
      if ("data" in vehicleResult) setVehicles(vehicleResult.data.items);
      if ("data" in invoiceResult) setInvoices(invoiceResult.data.items);
      if (!silent) {
        setIsLoading(false);
      }
    },
    [learnerId]
  );

  useEffect(() => {
    loadLearner();
  }, [loadLearner]);

  useLiveEvents(
    LEARNER_DETAIL_EVENT_TYPES,
    (event) => {
      if (event.learnerId && event.learnerId !== learnerId) return;
      loadLearner(true);
    },
    () => {
      loadLearner(true);
    }
  );

  async function handleConvert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!learner) return;
    setError(null);
    const parsed = convertSchema.safeParse({ courseId: selectedCourseId });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Choose a course.");
      return;
    }

    setIsSaving(true);
    const result = await convertLearner(learner.id, parsed.data);
    setIsSaving(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }

    setIsConvertOpen(false);
    setConvertedPassword(result.data.temporaryPassword);
    setSuccess(
      result.data.temporaryPassword
        ? "Learner converted and enrolled."
        : "Learner converted and enrolled. They can sign in with their existing password."
    );
    await loadLearner();
  }

  function openEditModal() {
    if (!learner) return;
    setEditPickup(learner.pickupAddress ?? "");
    setEditDob(learner.dateOfBirth ?? "");
    setEditLlrNumber(learner.llrNumber ?? "");
    setEditLlrIssueDate(learner.llrIssueDate ? formatDateInputIST(learner.llrIssueDate) : "");
    setEditFieldErrors({});
    setIsEditOpen(true);
  }

  async function handleSaveProfileDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!learner) return;
    setError(null);
    setEditFieldErrors({});

    const nextErrors: {
      pickupAddress?: string;
      dateOfBirth?: string;
      llrNumber?: string;
      llrIssueDate?: string;
    } = {};

    const pickupParsed = pickupAddressSchema.safeParse(editPickup);
    if (!pickupParsed.success) {
      nextErrors.pickupAddress = pickupParsed.error.issues[0]?.message;
    }

    const dobParsed = optionalDateOfBirthSchema.safeParse(editDob);
    if (!dobParsed.success) {
      nextErrors.dateOfBirth = dobParsed.error.issues[0]?.message;
    } else if (dobParsed.data) {
      const dobErr = getDateOfBirthError(dobParsed.data, learner.vehicleType);
      if (dobErr) nextErrors.dateOfBirth = dobErr;
    }

    const llrNumParsed = llrNumberSchema.safeParse(editLlrNumber);
    if (!llrNumParsed.success) {
      nextErrors.llrNumber = llrNumParsed.error.issues[0]?.message;
    }

    const llrIso = editLlrIssueDate ? toIstIsoFromDateInput(editLlrIssueDate) : undefined;
    const llrDateParsed = optionalLlrIssueDateSchema.safeParse(llrIso);
    if (!llrDateParsed.success) {
      nextErrors.llrIssueDate = llrDateParsed.error.issues[0]?.message;
    }

    if (Object.keys(nextErrors).length > 0) {
      setEditFieldErrors(nextErrors);
      return;
    }

    setIsSaving(true);
    const result = await updateLearner(learner.id, {
      pickupAddress: pickupParsed.success ? pickupParsed.data : undefined,
      ...(dobParsed.success && dobParsed.data ? { dateOfBirth: dobParsed.data } : {}),
      ...(llrNumParsed.success && llrNumParsed.data ? { llrNumber: llrNumParsed.data } : {}),
      ...(llrDateParsed.success && llrDateParsed.data ? { llrIssueDate: llrDateParsed.data } : {}),
    });
    setIsSaving(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    setIsEditOpen(false);
    setSuccess("Learner details updated.");
    await loadLearner();
  }

  async function handleUploadDocuments(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!learner) return;
    setUploadError(null);
    const form = event.currentTarget;
    const rawData = new FormData(form);
    const payload = new FormData();
    const checks: Array<{ key: string; label: string; allowed: Set<string> }> = [
      { key: "idProof", label: "ID proof", allowed: ALLOWED_DOC_MIMES },
      { key: "addressProof", label: "Address proof", allowed: ALLOWED_DOC_MIMES },
      { key: "photo", label: "Photo", allowed: ALLOWED_PHOTO_MIMES },
    ];
    let fileCount = 0;
    for (const check of checks) {
      const value = rawData.get(check.key);
      if (value instanceof File && value.size > 0) {
        if (value.size > MAX_DOC_BYTES) {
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
        fileCount += 1;
      }
    }
    if (fileCount === 0) {
      setUploadError("Choose at least one document to upload.");
      return;
    }

    setUploading(true);
    const result = await uploadLearnerDocuments(learner.id, payload);
    setUploading(false);
    if ("error" in result) {
      setUploadError(result.error.error.message);
      return;
    }

    setLearner(result.data);
    setIsDocumentsOpen(false);
    setSuccess("Learner documents uploaded.");
  }

  async function submitBookTest(
    targetEnrollmentId: string,
    targetDate: string,
    targetVehicleId?: string
  ) {
    if (!learner) return;
    setError(null);
    setTestError(null);
    setIsSaving(true);
    const result = await bookLicenceTest(targetEnrollmentId, {
      testDate: toIstIsoFromDateInput(targetDate),
      vehicleId: targetVehicleId || undefined,
    });
    setIsSaving(false);
    if ("error" in result) {
      const { code, message } = result.error.error;
      setTestError({
        code,
        message: formatTestErrorMessage(code, message, learner, targetDate),
      });
      return;
    }

    setIsTestOpen(false);
    setSuccess("Licence test booked.");
    await loadLearner();
  }

  async function handleBookTest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!learner) return;
    setError(null);
    setTestError(null);
    const parsed = licenceTestSchema.safeParse({
      enrollmentId: testEnrollmentId,
      testDate,
      vehicleId: testVehicleId || undefined,
    });
    if (!parsed.success) {
      setTestError({
        code: "VALIDATION_FAILED",
        message: parsed.error.issues[0]?.message ?? "Check the test details.",
      });
      return;
    }

    await submitBookTest(parsed.data.enrollmentId, parsed.data.testDate, parsed.data.vehicleId);
  }

  async function handleBookOnEligibleDate() {
    if (!learner || !learner.llrIssueDate) return;
    const targetEnrollmentId = testEnrollmentId || eligibleForTest[0]?.id;
    if (!targetEnrollmentId) return;
    const eligibleDate = addDaysToDate(learner.llrIssueDate, 30);
    const eligibleDateInput = formatDateInputIST(eligibleDate);
    setTestDate(eligibleDateInput);
    setTestEnrollmentId(targetEnrollmentId);
    await submitBookTest(targetEnrollmentId, eligibleDateInput, testVehicleId || undefined);
  }

  async function handleRecordTestResult(testId: string, resultValue: TestResult) {
    setError(null);
    setOfferNextCourse(false);
    setIsSaving(true);
    const response = await recordLicenceTestResult(testId, { result: resultValue });
    setIsSaving(false);
    if ("error" in response) {
      setError(response.error.error.message);
      return;
    }
    if (response.data.offerNextCourse) {
      setOfferNextCourse(true);
      setSuccess("Test passed. You can offer the next course to this learner.");
    } else {
      setSuccess("Test failed recorded. Extra lessons and a retake test are allowed.");
    }
    await loadLearner();
  }

  async function handleOfferNextCourse() {
    if (!learner) return;
    setError(null);
    setIsSaving(true);
    const result = await offerNextCourseEnquiry(learner.id);
    setIsSaving(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    setSuccess(`Created an enquiry for ${result.data.nextCourseName} for ${learner.name}.`);
  }

  async function handleToggleFemalePreference(nextValue: boolean) {
    if (!learner) return;
    setError(null);
    setIsSaving(true);
    const result = await updateLearner(learner.id, { prefersWomanInstructor: nextValue });
    setIsSaving(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    setLearner(result.data);
    setSuccess(
      nextValue
        ? "Preference saved: female instructors will be filtered by default."
        : "Preference cleared: all instructors will be shown by default."
    );
  }

  async function handleCreateShareLink() {
    if (!learner) return;
    setError(null);
    const result = await createShareLink(learner.id);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    const url = result.data.url.startsWith("http")
      ? result.data.url
      : `${window.location.origin}${result.data.url}`;
    setShareUrl(url);
  }

  const lessonColumns: TableColumn<LearnerDetail["lessons"][number]>[] = [
    {
      key: "time",
      header: "When (IST)",
      render: (lesson) => (
        <span className="tabular-nums">{formatDateTimeIST(lesson.startsAt)}</span>
      ),
    },
    { key: "instructor", header: "Instructor", render: (lesson) => lesson.instructorName },
    {
      key: "vehicle",
      header: "Vehicle",
      render: (lesson) => (
        <div>
          <span className="block text-[#111111]">
            {formatVehicleLabel(lesson.vehicleName, lesson.makeModel)}
          </span>
          <span className="block text-xs text-[#4B5563] tabular-nums">
            {lesson.vehicleRegistration}
          </span>
        </div>
      ),
    },
    {
      key: "lesson",
      header: "Lesson",
      render: (lesson) => <span className="tabular-nums">{formatLessonProgressLabel(lesson)}</span>,
    },
    { key: "status", header: "Status", render: (lesson) => <StatusBadge status={lesson.status} /> },
  ];

  const invoiceColumns: TableColumn<Invoice>[] = [
    { key: "number", header: "Invoice", render: (invoice) => invoice.number },
    { key: "course", header: "Course", render: (invoice) => invoice.courseName },
    {
      key: "status",
      header: "Status",
      render: (invoice) => <StatusBadge status={invoice.status} />,
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      render: (invoice) => formatRupees(invoice.grandTotal),
    },
    {
      key: "balance",
      header: "Balance",
      align: "right",
      render: (invoice) => formatRupees(invoice.balance),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (invoice) => (
        <Link className="text-xs font-medium text-[#E45732] hover:underline" href="/invoices">
          Manage in Invoices
        </Link>
      ),
    },
  ];

  if (isLoading) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <Spinner label="Loading learner details" />
      </div>
    );
  }

  if (!learner) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-6 sm:px-6 lg:px-8">
        {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
        <EmptyState description="The learner record is unavailable." title="Learner not found" />
      </div>
    );
  }

  const llrEligibleFrom = learner.llrIssueDate ? addDaysToDate(learner.llrIssueDate, 30) : null;
  const llrExpiresOn = learner.llrIssueDate ? addMonthsToDate(learner.llrIssueDate, 6) : null;
  const eligibleForTest = learner.enrollments.filter(
    (enrollment) => enrollment.status === "COURSE_DONE" || enrollment.status === "FAILED"
  );
  const passedEnrollment = learner.enrollments.find((enrollment) => enrollment.status === "PASSED");
  const failedEnrollment = learner.enrollments.find((enrollment) => enrollment.status === "FAILED");
  const nextCourseLabel = passedEnrollment
    ? passedEnrollment.courseName.toLowerCase().includes("two-wheeler")
      ? "Car Learner"
      : "Refresher"
    : "Refresher";
  const showPassedCard = Boolean(passedEnrollment || offerNextCourse);
  const canStaffAct = session?.role === "OWNER" || session?.role === "STAFF";

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              className="inline-flex min-h-11 items-center rounded-lg border border-[#E5E7EB] bg-white px-4 text-sm font-medium text-[#374151] hover:bg-[#F8F9FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]"
              href={`/booking?learnerId=${learner.id}${learner.status === "PROSPECT" ? "&trial=1" : ""}`}
            >
              {learner.status === "PROSPECT" ? "Book trial lesson" : "Book lesson"}
            </Link>
            <Button onClick={handleCreateShareLink} variant="secondary">
              Share progress
            </Button>
            <Button onClick={() => setIsDocumentsOpen(true)} variant="secondary">
              Upload documents
            </Button>
            {learner.status === "PROSPECT" ? (
              <Button
                onClick={() => {
                  setSelectedCourseId(learner.preferredCourseId ?? "");
                  setIsConvertOpen(true);
                }}
              >
                Convert learner
              </Button>
            ) : null}
          </div>
        }
        description={learner.phone}
        title={learner.name}
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {testError ? (
        <div className="space-y-2">
          <ErrorBanner
            code={testError.code}
            message={testError.message}
            onDismiss={() => setTestError(null)}
            title={formatErrorTitle(testError.code)}
          />
          {testError.code === "LICENCE_NOT_ELIGIBLE" &&
          llrEligibleFrom &&
          (testEnrollmentId || eligibleForTest[0]?.id) ? (
            <Button
              isLoading={isSaving}
              onClick={handleBookOnEligibleDate}
              size="small"
              variant="secondary"
            >
              Book on {formatDateIST(llrEligibleFrom)}
            </Button>
          ) : null}
        </div>
      ) : null}
      {success ? (
        <Toast message={success} onDismiss={() => setSuccess(null)} variant="success" />
      ) : null}

      {showPassedCard ? (
        <Card className="border-l-4 border-l-emerald-600 bg-emerald-50/40">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[#111111]">
                Licence test passed — follow up with {learner.name}
              </p>
              <p className="mt-1 text-sm text-[#4B5563]">
                Ask for a quick review on WhatsApp or create an enquiry for {nextCourseLabel}.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                className="inline-flex min-h-11 items-center rounded-lg border border-green-300 bg-green-50 px-4 text-sm font-medium text-green-900 hover:bg-green-100"
                href={buildWhatsAppUrl(
                  learner.phone,
                  `Congratulations ${learner.name} on passing your driving test! We would love a quick review of your experience with our school.`
                )}
                rel="noopener noreferrer"
                target="_blank"
              >
                Ask for review
              </a>
              {canStaffAct ? (
                <Button isLoading={isSaving} onClick={handleOfferNextCourse}>
                  Offer next course ({nextCourseLabel})
                </Button>
              ) : null}
            </div>
          </div>
        </Card>
      ) : null}

      {failedEnrollment && canStaffAct ? (
        <Card className="border-l-4 border-l-amber-500 bg-amber-50/60">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-amber-950">
                Test not passed yet — next steps
              </p>
              <p className="mt-1 text-sm text-amber-900">
                Book extra practice lessons or schedule a retest when {learner.name} is ready.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                className="inline-flex min-h-11 items-center rounded-lg border border-amber-300 bg-white px-4 text-sm font-medium text-amber-950 hover:bg-amber-100"
                href={`/booking?learnerId=${learner.id}`}
              >
                Book extra lessons
              </Link>
              <Button
                onClick={() => {
                  setTestEnrollmentId(failedEnrollment.id);
                  setTestVehicleId(learner.mostUsedVehicleId ?? "");
                  setTestError(null);
                  setIsTestOpen(true);
                }}
              >
                Book a retest
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <p className="text-[13px] font-medium text-[#4B5563]">Learner status</p>
          <div className="mt-2">
            <StatusBadge status={learner.status} />
          </div>
        </Card>
        <Card>
          <p className="text-[13px] font-medium text-[#4B5563]">Documents</p>
          <div className="mt-2">
            <Badge
              variant={
                (learner.documentChecklist?.allComplete ?? learner.documentsComplete)
                  ? "success"
                  : "warning"
              }
            >
              {(learner.documentChecklist?.allComplete ?? learner.documentsComplete)
                ? "All complete"
                : "Documents pending"}
            </Badge>
          </div>
        </Card>
        <Card>
          <p className="text-[13px] font-medium text-[#4B5563]">Test readiness</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge variant={learner.isReady ? "success" : "neutral"}>
              {learner.isReady ? "Ready for test" : "Not ready"}
            </Badge>
            {learner.readyForLlTest ? <Badge variant="primary">Ready for LL test</Badge> : null}
          </div>
        </Card>
        <Card>
          <p className="text-[13px] font-medium text-[#4B5563]">Outstanding dues</p>
          <p className="mt-1.5 text-2xl font-semibold text-[#111111] tabular-nums">
            {formatRupees(learner.dues)}
          </p>
        </Card>
      </div>

      <DocumentChecklistCard
        checklist={learner.documentChecklist}
        documents={learner.documents}
        onUploadClick={() => {
          setUploadError(null);
          setIsDocumentsOpen(true);
        }}
        signatureDataUrl={
          learner.enrollments.find((enr) => enr.signatureDataUrl)?.signatureDataUrl ?? null
        }
        signedAt={learner.enrollments.find((enr) => enr.signedAt)?.signedAt ?? null}
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#111111]">
            Learner profile and licence clock
          </h2>
          {session?.role === "OWNER" || session?.role === "STAFF" ? (
            <Button onClick={openEditModal} size="small" variant="secondary">
              Edit details
            </Button>
          ) : null}
        </div>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-[#4B5563]">Address</dt>
            <dd className="mt-1 text-sm text-[#111111]">{learner.address ?? "Not provided"}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#4B5563]">Pickup address</dt>
            <dd className="mt-1 text-sm text-[#111111]">
              {learner.pickupAddress ?? "Not provided"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#4B5563]">Vehicle wanted</dt>
            <dd className="mt-1 text-sm text-[#111111]">{formatEnumLabel(learner.vehicleType)}</dd>
          </div>
          {learner.preferredCourseName ? (
            <div>
              <dt className="text-xs font-medium text-[#4B5563]">Preferred course</dt>
              <dd className="mt-1 text-sm text-[#111111]">{learner.preferredCourseName}</dd>
            </div>
          ) : null}
          <div>
            <dt className="text-xs font-medium text-[#4B5563]">Date of birth</dt>
            <dd className="mt-1 text-sm text-[#111111] tabular-nums">
              {learner.dateOfBirth ? formatDateIST(learner.dateOfBirth) : "Not on file"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#4B5563]">Instructor preference</dt>
            <dd className="mt-1 text-sm text-[#111111]">
              {session?.role === "OWNER" || session?.role === "STAFF" ? (
                <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-sm text-[#111111]">
                  <input
                    checked={learner.prefersWomanInstructor}
                    className="size-4 accent-primary"
                    disabled={isSaving}
                    onChange={(event) => handleToggleFemalePreference(event.target.checked)}
                    type="checkbox"
                  />
                  <span>Prefers a woman instructor</span>
                </label>
              ) : learner.prefersWomanInstructor ? (
                "Prefers a woman instructor"
              ) : (
                "No preference"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#4B5563]">LLR number</dt>
            <dd className="mt-1 text-sm text-[#111111] tabular-nums">
              {learner.llrNumber ?? "Not on file"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#4B5563]">LLR issue date</dt>
            <dd className="mt-1 text-sm text-[#111111] tabular-nums">
              {learner.llrIssueDate ? formatDateIST(learner.llrIssueDate) : "Not on file"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#4B5563]">
              Test window (30 days to 6 months)
            </dt>
            <dd className="mt-1 text-sm text-[#111111] tabular-nums">
              {llrEligibleFrom && llrExpiresOn
                ? `${formatDateIST(llrEligibleFrom)} – ${formatDateIST(llrExpiresOn)}`
                : "Requires LLR date"}
            </dd>
          </div>
        </dl>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[#111111]">Enrollments</h2>
          {eligibleForTest.length ? (
            <Button
              onClick={() => {
                setTestEnrollmentId(eligibleForTest[0]?.id ?? "");
                setTestVehicleId(learner.mostUsedVehicleId ?? "");
                setTestError(null);
                setIsTestOpen(true);
              }}
              variant="secondary"
            >
              Book licence test
            </Button>
          ) : null}
        </div>
        {learner.enrollments.length ? (
          <div className="mt-4 space-y-3">
            {learner.enrollments.map((enrollment) => {
              const lessonsUsed = Math.max(0, enrollment.lessonCount - enrollment.lessonsRemaining);
              return (
                <div className="rounded-lg border border-[#E5E7EB] p-4" key={enrollment.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-[#111111]">{enrollment.courseName}</p>
                      <p className="mt-1 text-sm text-[#4B5563] tabular-nums">
                        Lesson {lessonsUsed} of {enrollment.lessonCount} ·{" "}
                        {enrollment.lessonsRemaining} remaining
                      </p>
                      {enrollment.testDate ? (
                        <p className="mt-1 text-sm text-[#4B5563] tabular-nums">
                          Test date: {formatDateIST(enrollment.testDate)}
                        </p>
                      ) : null}
                    </div>
                    <StatusBadge status={enrollment.status} />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-4">
            <EmptyState
              description="Convert this prospect to create an enrollment."
              title="No enrollments"
            />
          </div>
        )}
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[#111111]">Invoices and dues</h2>
          <Link className="text-sm font-medium text-[#E45732] hover:underline" href="/invoices">
            Open billing
          </Link>
        </div>
        {invoices.length ? (
          <>
            <div className="mt-4 hidden md:block">
              <Table columns={invoiceColumns} getRowKey={(inv) => inv.id} rows={invoices} />
            </div>
            <ul className="mt-4 space-y-3 md:hidden">
              {invoices.map((invoice) => (
                <li className="rounded-lg border border-[#E5E7EB] p-3" key={invoice.id}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-[#111111]">{invoice.number}</p>
                      <p className="text-xs text-[#4B5563]">{invoice.courseName}</p>
                    </div>
                    <StatusBadge status={invoice.status} />
                  </div>
                  <div className="mt-2 flex justify-between text-xs text-[#4B5563] tabular-nums">
                    <span>Total {formatRupees(invoice.grandTotal)}</span>
                    <span className="font-semibold text-[#111111]">
                      Due {formatRupees(invoice.balance)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="mt-4">
            <EmptyState
              description="Invoices for this learner will appear here."
              title="No invoices"
            />
          </div>
        )}
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-[#111111]">Licence test history</h2>
        {learner.licenceTests.length ? (
          <ul className="mt-4 divide-y divide-[#E5E7EB]">
            {learner.licenceTests.map((test) => (
              <li className="flex flex-wrap items-center justify-between gap-3 py-3" key={test.id}>
                <div>
                  <span className="block text-sm text-[#111827] tabular-nums">
                    {formatDateIST(test.testDate)} · Attempt {test.attemptNumber}
                    {test.vehicleName || test.vehicleRegistration
                      ? ` · ${formatVehicleLabel(test.vehicleName ?? test.vehicleRegistration ?? "", test.makeModel)}`
                      : ""}
                  </span>
                  {test.vehicleRegistration ? (
                    <span className="block text-xs text-[#4B5563] tabular-nums">
                      {test.vehicleRegistration}
                    </span>
                  ) : null}
                </div>
                {test.result ? (
                  <StatusBadge status={test.result} />
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="info">Pending</Badge>
                    <Button
                      isLoading={isSaving}
                      onClick={() => handleRecordTestResult(test.id, "PASSED")}
                      size="small"
                    >
                      Mark passed
                    </Button>
                    <Button
                      isLoading={isSaving}
                      onClick={() => handleRecordTestResult(test.id, "FAILED")}
                      size="small"
                      variant="secondary"
                    >
                      Mark failed
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-4">
            <EmptyState description="Licence tests will appear here." title="No test history" />
          </div>
        )}
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-[#111111]">Lesson history</h2>
        {learner.lessons.length ? (
          <>
            <div className="mt-4 hidden md:block">
              <Table
                columns={lessonColumns}
                getRowKey={(lesson) => lesson.id}
                rows={learner.lessons}
              />
            </div>
            <ul className="mt-4 space-y-3 md:hidden">
              {learner.lessons.map((lesson) => (
                <li className="rounded-lg border border-[#E5E7EB] p-3" key={lesson.id}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-[#111111] tabular-nums">
                        {formatDateTimeIST(lesson.startsAt)}
                      </p>
                      <p className="mt-0.5 text-xs text-[#4B5563]">
                        {lesson.instructorName} ·{" "}
                        {formatVehicleLabel(lesson.vehicleName, lesson.makeModel)}
                      </p>
                      <p className="text-xs text-[#4B5563] tabular-nums">
                        {lesson.vehicleRegistration}
                      </p>
                      <p className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
                        {formatLessonProgressLabel(lesson)}
                      </p>
                    </div>
                    <StatusBadge status={lesson.status} />
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="mt-4">
            <EmptyState description="Booked lessons will appear here." title="No lesson history" />
          </div>
        )}
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#111111]">Practice test history</h2>
          <Badge variant={learner.readyForLlTest ? "primary" : "neutral"}>
            {learner.readyForLlTest ? "Ready for LL test" : "Practice in progress"}
          </Badge>
        </div>
        {learner.practiceAttempts && learner.practiceAttempts.length > 0 ? (
          <ul className="mt-3 divide-y divide-[#E5E7EB]">
            {learner.practiceAttempts.map((attempt) => (
              <li
                className="flex items-center justify-between gap-2 py-2.5 text-sm"
                key={attempt.id}
              >
                <time className="text-[#4B5563] tabular-nums">
                  {formatDateTimeIST(attempt.createdAt)}
                </time>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[#111111] tabular-nums">
                    {attempt.score}/{attempt.total}
                  </span>
                  <Badge variant={attempt.passed ? "success" : "warning"}>
                    {attempt.passed ? "Pass" : "Below pass"}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-[#4B5563]">No practice test attempts recorded yet.</p>
        )}
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-[#111111]">Progress notes</h2>
        {learner.progressNotes.length ? (
          <ul className="mt-4 divide-y divide-[#E5E7EB]">
            {learner.progressNotes.map((note) => (
              <li className="py-4" key={note.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <time className="text-sm text-[#4B5563] tabular-nums">
                    {formatDateTimeIST(note.createdAt)}
                  </time>
                  <Badge variant="primary">Rating {note.rating}/5</Badge>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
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
              description="Instructor notes will appear after lessons."
              title="No progress notes"
            />
          </div>
        )}
      </Card>

      <LearnerModals
        convertedPassword={convertedPassword}
        courses={courses}
        editDob={editDob}
        editFieldErrors={editFieldErrors}
        editLlrIssueDate={editLlrIssueDate}
        editLlrNumber={editLlrNumber}
        editPickup={editPickup}
        eligibleForTest={eligibleForTest}
        isConvertOpen={isConvertOpen}
        isDocumentsOpen={isDocumentsOpen}
        isEditOpen={isEditOpen}
        isSaving={isSaving}
        isTestOpen={isTestOpen}
        learner={learner}
        llrEligibleFrom={llrEligibleFrom}
        llrExpiresOn={llrExpiresOn}
        onBookOnEligibleDate={handleBookOnEligibleDate}
        onBookTest={handleBookTest}
        onCloseConvert={() => setIsConvertOpen(false)}
        onCloseConvertedPassword={() => setConvertedPassword(null)}
        onCloseDocuments={() => setIsDocumentsOpen(false)}
        onCloseEdit={() => setIsEditOpen(false)}
        onCloseShare={() => setShareUrl(null)}
        onCloseTest={() => setIsTestOpen(false)}
        onConvert={handleConvert}
        onCopiedShare={() => setSuccess("Share link copied.")}
        onCourseChange={setSelectedCourseId}
        onEditDobChange={setEditDob}
        onEditLlrIssueDateChange={setEditLlrIssueDate}
        onEditLlrNumberChange={setEditLlrNumber}
        onEditPickupChange={setEditPickup}
        onSaveProfileDetails={handleSaveProfileDetails}
        onTestDateChange={setTestDate}
        onTestEnrollmentChange={setTestEnrollmentId}
        onTestVehicleChange={setTestVehicleId}
        onUploadDocuments={handleUploadDocuments}
        selectedCourseId={selectedCourseId}
        shareUrl={shareUrl}
        testDate={testDate}
        testEnrollmentId={testEnrollmentId}
        testError={testError}
        testVehicleId={testVehicleId}
        uploadError={uploadError}
        uploading={uploading}
        vehicles={vehicles}
      />
    </div>
  );
}
