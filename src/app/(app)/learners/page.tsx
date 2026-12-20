"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { createProspect, getLearners, type LearnerSummary } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, type TableColumn } from "@/components/ui/table";
import { Toast } from "@/components/ui/toast";
import { useLiveEvents, type LiveEventType } from "@/lib/use-live-events";
import { formatDateIST, toIstIsoFromDateInput } from "@/lib/format";
import {
  getDateOfBirthError,
  llrNumberSchema,
  mobilePhoneSchema,
  optionalDateOfBirthSchema,
  optionalLlrIssueDateSchema,
  personNameSchema,
  pickupAddressSchema,
  sanitizeLlrNumberInput,
  sanitizeMobileInput,
} from "@/lib/validation";

const LEARNERS_EVENT_TYPES: readonly LiveEventType[] = [
  "enquiry.created",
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
];

const prospectSchema = z
  .object({
    name: personNameSchema,
    phone: mobilePhoneSchema,
    address: z.string().trim().optional(),
    pickupAddress: pickupAddressSchema,
    vehicleType: z.enum(["CAR", "SCOOTER"]),
    dateOfBirth: optionalDateOfBirthSchema,
    llrNumber: llrNumberSchema,
    llrIssueDate: optionalLlrIssueDateSchema,
    prefersWomanInstructor: z.boolean(),
  })
  .superRefine((data, ctx) => {
    if (data.dateOfBirth) {
      const dobError = getDateOfBirthError(data.dateOfBirth, data.vehicleType);
      if (dobError) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: dobError,
          path: ["dateOfBirth"],
        });
      }
    }
  });

type ProspectFieldErrors = {
  name?: string;
  phone?: string;
  pickupAddress?: string;
  dateOfBirth?: string;
  llrNumber?: string;
  llrIssueDate?: string;
};

function formatCourseProgress(learner: LearnerSummary): string {
  const active = learner.activeEnrollment;
  if (!active) return "No active course";
  const used = Math.max(0, active.lessonCount - active.lessonsRemaining);
  return `Lesson ${used} of ${active.lessonCount}`;
}

export default function LearnersPage() {
  const [learners, setLearners] = useState<LearnerSummary[]>([]);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [onlyLlReady, setOnlyLlReady] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<ProspectFieldErrors>({});
  const [success, setSuccess] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [pickupAddress, setPickupAddress] = useState("");
  const [vehicleType, setVehicleType] = useState<"CAR" | "SCOOTER">("CAR");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [llrNumber, setLlrNumber] = useState("");
  const [llrIssueDate, setLlrIssueDate] = useState("");
  const [prefersWomanInstructor, setPrefersWomanInstructor] = useState(false);

  const loadLearners = useCallback(
    async (silent = false) => {
      if (!silent) {
        setIsLoading(true);
        setError(null);
      }
      const result = await getLearners(search, { llReady: onlyLlReady });
      if ("error" in result) {
        if (!silent) {
          setError(result.error.error.message);
          setLearners([]);
        }
      } else {
        setLearners(result.data.items);
      }
      if (!silent) {
        setIsLoading(false);
      }
    },
    [onlyLlReady, search]
  );

  useEffect(() => {
    loadLearners();
  }, [loadLearners]);

  useLiveEvents(
    LEARNERS_EVENT_TYPES,
    () => {
      loadLearners(true);
    },
    () => {
      loadLearners(true);
    }
  );

  async function handleCreateProspect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    const parsed = prospectSchema.safeParse({
      name,
      phone,
      address: address || undefined,
      pickupAddress,
      vehicleType,
      dateOfBirth,
      llrNumber,
      llrIssueDate: llrIssueDate ? toIstIsoFromDateInput(llrIssueDate) : undefined,
      prefersWomanInstructor,
    });
    if (!parsed.success) {
      const nextErrors: ProspectFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof ProspectFieldErrors | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setIsCreating(true);
    const result = await createProspect(parsed.data);
    setIsCreating(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }

    setIsModalOpen(false);
    setName("");
    setPhone("");
    setAddress("");
    setPickupAddress("");
    setDateOfBirth("");
    setLlrNumber("");
    setLlrIssueDate("");
    setPrefersWomanInstructor(false);
    setSuccess("Prospect created.");
    await loadLearners();
  }

  const columns: TableColumn<LearnerSummary>[] = [
    {
      key: "learner",
      header: "Learner",
      render: (learner) => (
        <div>
          <Link
            className="font-medium text-[#E45732] hover:underline"
            href={`/learners/${learner.id}`}
          >
            {learner.name}
          </Link>
          <p className="text-xs text-[#4B5563] tabular-nums">{learner.phone}</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (learner) => <StatusBadge status={learner.status} />,
    },
    {
      key: "documents",
      header: "Documents",
      render: (learner) => (
        <Badge variant={learner.documentsComplete ? "success" : "warning"}>
          {learner.documentsComplete ? "Complete" : "Missing"}
        </Badge>
      ),
    },
    {
      key: "readiness",
      header: "Readiness",
      render: (learner) => (
        <div className="flex flex-wrap gap-1.5">
          <Badge variant={learner.isReady ? "success" : "neutral"}>
            {learner.isReady ? "Ready" : "Not ready"}
          </Badge>
          {learner.readyForLlTest ? <Badge variant="primary">Ready for LL test</Badge> : null}
        </div>
      ),
    },
    {
      key: "llr",
      header: "LLR",
      render: (learner) =>
        learner.llrIssueDate ? (
          <span className="text-xs text-[#374151] tabular-nums">
            {formatDateIST(learner.llrIssueDate)}
          </span>
        ) : (
          <Badge variant="warning">No LLR</Badge>
        ),
    },
    {
      key: "course",
      header: "Course",
      render: (learner) =>
        learner.activeEnrollment ? (
          <div>
            <span className="text-[#111111]">{learner.activeEnrollment.courseName}</span>
            <span className="block text-xs text-[#4B5563] tabular-nums">
              {formatCourseProgress(learner)}
            </span>
          </div>
        ) : (
          <span className="text-[#4B5563]">No active course</span>
        ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (learner) => (
        <Link
          className="text-xs font-medium text-[#E45732] hover:underline"
          href={`/learners/${learner.id}`}
        >
          Open
        </Link>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        action={<Button onClick={() => setIsModalOpen(true)}>Create prospect</Button>}
        description="Search learners, inspect documents, readiness, LLR dates, and enrollments."
        title="Learners"
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {success ? (
        <Toast message={success} onDismiss={() => setSuccess(null)} variant="success" />
      ) : null}

      <form
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(query.trim());
        }}
      >
        <div className="flex-1">
          <Input
            label="Search learners"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name or phone"
            value={query}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="secondary">
            Search
          </Button>
          <Button
            aria-pressed={onlyLlReady}
            onClick={() => setOnlyLlReady((value) => !value)}
            type="button"
            variant={onlyLlReady ? "primary" : "secondary"}
          >
            {onlyLlReady ? "Ready for LL test ✓" : "Ready for LL test"}
          </Button>
          {search || onlyLlReady ? (
            <Button
              onClick={() => {
                setQuery("");
                setSearch("");
                setOnlyLlReady(false);
              }}
              variant="ghost"
            >
              Clear
            </Button>
          ) : null}
        </div>
      </form>

      {isLoading ? (
        <div className="flex min-h-56 items-center justify-center">
          <Spinner label="Loading learners" />
        </div>
      ) : error && learners.length === 0 ? (
        <EmptyState
          description="Try again when the service is available."
          title="Learners could not be loaded"
        />
      ) : learners.length ? (
        <>
          <div className="hidden md:block">
            <Table columns={columns} getRowKey={(learner) => learner.id} rows={learners} />
          </div>
          <ul className="space-y-3 md:hidden">
            {learners.map((learner) => (
              <li key={learner.id}>
                <Link
                  className="block rounded-lg border border-[#E5E7EB] bg-white p-4 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]"
                  href={`/learners/${learner.id}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#111111]">{learner.name}</p>
                      <p className="mt-0.5 text-xs text-[#4B5563] tabular-nums">{learner.phone}</p>
                    </div>
                    <StatusBadge status={learner.status} />
                  </div>
                  {learner.activeEnrollment ? (
                    <p className="mt-2 text-xs font-medium text-[#374151] tabular-nums">
                      {learner.activeEnrollment.courseName} · {formatCourseProgress(learner)}
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Badge variant={learner.documentsComplete ? "success" : "warning"}>
                      {learner.documentsComplete ? "Documents complete" : "Documents missing"}
                    </Badge>
                    <Badge variant={learner.isReady ? "success" : "neutral"}>
                      {learner.isReady ? "Ready for test" : "Not ready"}
                    </Badge>
                    {learner.readyForLlTest ? (
                      <Badge variant="primary">Ready for LL test</Badge>
                    ) : null}
                    {!learner.llrIssueDate ? <Badge variant="warning">No LLR</Badge> : null}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <EmptyState
          description={
            search
              ? "No learners match your search."
              : "Create a prospect to begin a learner record."
          }
          title="No learners found"
        />
      )}

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Create prospect">
        <form className="space-y-4" noValidate onSubmit={handleCreateProspect}>
          <Input
            error={fieldErrors.name}
            label="Name"
            onChange={(event) => setName(event.target.value)}
            required
            value={name}
          />
          <Input
            autoComplete="tel"
            error={fieldErrors.phone}
            hint="This number becomes the login"
            inputMode="numeric"
            label="Mobile number"
            maxLength={10}
            onChange={(event) => setPhone(sanitizeMobileInput(event.target.value))}
            placeholder="10-digit mobile starting with 6–9"
            required
            type="tel"
            value={phone}
          />
          <Input
            label="Address (optional)"
            onChange={(event) => setAddress(event.target.value)}
            value={address}
          />
          <Input
            error={fieldErrors.pickupAddress}
            label="Pickup address"
            onChange={(event) => setPickupAddress(event.target.value)}
            placeholder="5–120 characters, e.g. Paud Road, Kothrud"
            required
            value={pickupAddress}
          />
          <Select
            label="Vehicle wanted"
            onChange={(event) => setVehicleType(event.target.value as "CAR" | "SCOOTER")}
            value={vehicleType}
          >
            <option value="CAR">Car</option>
            <option value="SCOOTER">Scooter</option>
          </Select>
          <Input
            error={fieldErrors.dateOfBirth}
            label="Date of birth (optional)"
            onChange={(event) => setDateOfBirth(event.target.value)}
            type="date"
            value={dateOfBirth}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              error={fieldErrors.llrNumber}
              label="LLR number (optional)"
              maxLength={20}
              onChange={(event) => setLlrNumber(sanitizeLlrNumberInput(event.target.value))}
              placeholder="e.g. MH12/2026/001234"
              value={llrNumber}
            />
            <Input
              error={fieldErrors.llrIssueDate}
              label="LLR issue date (optional)"
              onChange={(event) => setLlrIssueDate(event.target.value)}
              type="date"
              value={llrIssueDate}
            />
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm text-[#111827]">
            <input
              checked={prefersWomanInstructor}
              className="size-4 accent-primary"
              onChange={(event) => setPrefersWomanInstructor(event.target.checked)}
              type="checkbox"
            />
            Prefers a woman instructor
          </label>
          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <Button onClick={() => setIsModalOpen(false)} variant="secondary">
              Cancel
            </Button>
            <Button isLoading={isCreating} type="submit">
              Create prospect
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
