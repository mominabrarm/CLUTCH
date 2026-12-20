"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import {
  createEnquiry,
  getEnquiries,
  updateEnquiry,
  type Enquiry,
  type EnquiryStatus,
} from "@/lib/api-client";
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
import { Table, type TableColumn } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Toast } from "@/components/ui/toast";
import { useLiveEvents, type LiveEventType } from "@/lib/use-live-events";
import { formatDateTimeIST, formatEnumLabel, toIstIsoFromDateInput } from "@/lib/format";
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

const ENQUIRIES_EVENT_TYPES: readonly LiveEventType[] = [
  "enquiry.created",
  "learner.converted",
  "lesson.booked",
];

const enquirySchema = z
  .object({
    name: personNameSchema,
    phone: mobilePhoneSchema,
    source: z.enum(["CALL", "WALK_IN", "WHATSAPP"]),
    vehicleType: z.enum(["CAR", "SCOOTER"]),
    dateOfBirth: optionalDateOfBirthSchema,
    llrNumber: llrNumberSchema,
    llrIssueDate: optionalLlrIssueDateSchema,
    pickupAddress: pickupAddressSchema,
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

type EnquiryFieldErrors = {
  name?: string;
  phone?: string;
  pickupAddress?: string;
  dateOfBirth?: string;
  llrNumber?: string;
  llrIssueDate?: string;
};

const lostSchema = z.object({
  lostReason: z.string().trim().min(1, "Enter a reason."),
});

const enquiryStatuses: EnquiryStatus[] = ["NEW", "TRIAL_BOOKED", "CONVERTED", "LOST"];

export default function EnquiriesPage() {
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [status, setStatus] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [lostTarget, setLostTarget] = useState<Enquiry | null>(null);
  const [lostReason, setLostReason] = useState("");
  const [lostError, setLostError] = useState<string | undefined>(undefined);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [fieldErrors, setFieldErrors] = useState<EnquiryFieldErrors>({});
  const [source, setSource] = useState<"CALL" | "WALK_IN" | "WHATSAPP">("CALL");
  const [vehicleType, setVehicleType] = useState<"CAR" | "SCOOTER">("CAR");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [llrNumber, setLlrNumber] = useState("");
  const [llrIssueDate, setLlrIssueDate] = useState("");
  const [pickupAddress, setPickupAddress] = useState("");
  const [prefersWomanInstructor, setPrefersWomanInstructor] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadEnquiries = useCallback(
    async (silent = false) => {
      if (!silent) {
        setIsLoading(true);
        setError(null);
      }
      const result = await getEnquiries(status ? (status as EnquiryStatus) : undefined);
      if ("error" in result) {
        if (!silent) {
          setError(result.error.error.message);
          setEnquiries([]);
        }
      } else {
        setEnquiries(result.data.items);
      }
      if (!silent) {
        setIsLoading(false);
      }
    },
    [status]
  );

  useEffect(() => {
    loadEnquiries();
  }, [loadEnquiries, refreshKey]);

  useLiveEvents(
    ENQUIRIES_EVENT_TYPES,
    () => {
      loadEnquiries(true);
    },
    () => {
      loadEnquiries(true);
    }
  );

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    const parsed = enquirySchema.safeParse({
      name,
      phone,
      source,
      vehicleType,
      dateOfBirth,
      llrNumber,
      llrIssueDate: llrIssueDate ? toIstIsoFromDateInput(llrIssueDate) : undefined,
      pickupAddress,
      prefersWomanInstructor,
    });
    if (!parsed.success) {
      const nextErrors: EnquiryFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof EnquiryFieldErrors | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }
    setIsSaving(true);
    const result = await createEnquiry(parsed.data);
    setIsSaving(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }

    setIsCreateOpen(false);
    setName("");
    setPhone("");
    setDateOfBirth("");
    setLlrNumber("");
    setLlrIssueDate("");
    setPickupAddress("");
    setPrefersWomanInstructor(false);
    setSuccess("Enquiry created.");
    setRefreshKey((value) => value + 1);
  }

  async function handleMarkLost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!lostTarget) return;
    setError(null);
    setLostError(undefined);
    const parsed = lostSchema.safeParse({ lostReason });
    if (!parsed.success) {
      setLostError(parsed.error.issues[0]?.message ?? "Enter a reason.");
      return;
    }
    setIsSaving(true);
    const result = await updateEnquiry(lostTarget.id, {
      status: "LOST",
      lostReason: parsed.data.lostReason,
    });
    setIsSaving(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    setLostTarget(null);
    setLostReason("");
    setSuccess("Enquiry marked lost.");
    setRefreshKey((value) => value + 1);
  }

  const columns: TableColumn<Enquiry>[] = [
    {
      key: "person",
      header: "Prospect",
      render: (enquiry) => (
        <div>
          <Link
            className="font-medium text-[#E45732] hover:underline"
            href={`/learners/${enquiry.learnerId}`}
          >
            {enquiry.name}
          </Link>
          <p className="text-xs text-[#4B5563] tabular-nums">{enquiry.phone}</p>
        </div>
      ),
    },
    {
      key: "source",
      header: "Source",
      render: (enquiry) => (
        <div>
          <span>{formatEnumLabel(enquiry.source)}</span>
          {enquiry.interestedCourseName ? (
            <p className="text-xs font-medium text-[#E45732]">
              Next course: {enquiry.interestedCourseName}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (enquiry) => <StatusBadge status={enquiry.status} />,
    },
    {
      key: "created",
      header: "Created (IST)",
      render: (enquiry) => (
        <span className="tabular-nums">{formatDateTimeIST(enquiry.createdAt)}</span>
      ),
    },
    {
      key: "lostReason",
      header: "Lost reason",
      render: (enquiry) => enquiry.lostReason ?? "None",
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (enquiry) => (
        <div className="flex justify-end gap-2">
          {enquiry.status === "NEW" || enquiry.status === "TRIAL_BOOKED" ? (
            <Link
              className="inline-flex min-h-9 items-center rounded-lg border border-primary/30 bg-[#FDF2EE] px-3 text-xs font-medium text-primary hover:bg-indigo-100"
              href={`/learners/${enquiry.learnerId}`}
            >
              Convert
            </Link>
          ) : null}
          {enquiry.status === "NEW" ? (
            <Link
              className="inline-flex min-h-9 items-center rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#374151] hover:bg-[#F8F9FB]"
              href={`/booking?learnerId=${enquiry.learnerId}&trial=1`}
            >
              Book trial
            </Link>
          ) : null}
          {enquiry.status !== "LOST" && enquiry.status !== "CONVERTED" ? (
            <Button onClick={() => setLostTarget(enquiry)} size="small" variant="secondary">
              Mark lost
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        action={<Button onClick={() => setIsCreateOpen(true)}>New enquiry</Button>}
        description="Log calls, walk-ins, and WhatsApp enquiries; book trials or mark lost."
        title="Enquiries"
      />
      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {success ? (
        <Toast message={success} onDismiss={() => setSuccess(null)} variant="success" />
      ) : null}

      <div className="max-w-xs">
        <Select
          label="Filter by status"
          onChange={(event) => setStatus(event.target.value)}
          value={status}
        >
          <option value="">All statuses</option>
          {enquiryStatuses.map((item) => (
            <option key={item} value={item}>
              {formatEnumLabel(item)}
            </option>
          ))}
        </Select>
      </div>

      {isLoading ? (
        <div className="flex min-h-56 items-center justify-center">
          <Spinner label="Loading enquiries" />
        </div>
      ) : enquiries.length ? (
        <>
          <div className="hidden md:block">
            <Table columns={columns} getRowKey={(enquiry) => enquiry.id} rows={enquiries} />
          </div>
          <ul className="space-y-3 md:hidden">
            {enquiries.map((enquiry) => (
              <li key={enquiry.id}>
                <Card className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        className="font-semibold text-[#E45732] hover:underline"
                        href={`/learners/${enquiry.learnerId}`}
                      >
                        {enquiry.name}
                      </Link>
                      <p className="text-xs text-[#4B5563] tabular-nums">{enquiry.phone}</p>
                    </div>
                    <StatusBadge status={enquiry.status} />
                  </div>
                  <p className="text-xs text-[#4B5563] tabular-nums">
                    {formatEnumLabel(enquiry.source)} · {formatDateTimeIST(enquiry.createdAt)}
                  </p>
                  {enquiry.interestedCourseName ? (
                    <p className="text-xs font-medium text-[#E45732]">
                      Next course: {enquiry.interestedCourseName}
                    </p>
                  ) : null}
                  {enquiry.lostReason ? (
                    <p className="text-xs text-[#374151]">Lost reason: {enquiry.lostReason}</p>
                  ) : null}
                  {enquiry.status !== "LOST" && enquiry.status !== "CONVERTED" ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Link
                        className="inline-flex min-h-11 items-center rounded-lg border border-primary/30 bg-[#FDF2EE] px-3 text-sm font-medium text-primary hover:bg-indigo-100"
                        href={`/learners/${enquiry.learnerId}`}
                      >
                        Convert
                      </Link>
                      {enquiry.status === "NEW" ? (
                        <Link
                          className="inline-flex min-h-11 items-center rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#374151] hover:bg-[#F8F9FB]"
                          href={`/booking?learnerId=${enquiry.learnerId}&trial=1`}
                        >
                          Book trial
                        </Link>
                      ) : null}
                      <Button
                        onClick={() => setLostTarget(enquiry)}
                        size="small"
                        variant="secondary"
                      >
                        Mark lost
                      </Button>
                    </div>
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <EmptyState description="New enquiries will appear here." title="No enquiries" />
      )}

      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="New enquiry">
        <form className="space-y-4" noValidate onSubmit={handleCreate}>
          <Input
            error={fieldErrors.name}
            label="Name"
            onChange={(event) => setName(event.target.value)}
            required
            value={name}
          />
          <Input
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
          <Select
            label="Source"
            onChange={(event) => setSource(event.target.value as "CALL" | "WALK_IN" | "WHATSAPP")}
            value={source}
          >
            <option value="CALL">Call</option>
            <option value="WALK_IN">Walk-in</option>
            <option value="WHATSAPP">WhatsApp</option>
          </Select>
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
          <Input
            error={fieldErrors.pickupAddress}
            label="Pickup address"
            onChange={(event) => setPickupAddress(event.target.value)}
            placeholder="5–120 characters, e.g. Paud Road, Kothrud"
            required
            value={pickupAddress}
          />
          <label className="flex min-h-11 items-center gap-3 text-sm text-[#111827]">
            <input
              checked={prefersWomanInstructor}
              className="size-4 accent-primary"
              onChange={(event) => setPrefersWomanInstructor(event.target.checked)}
              type="checkbox"
            />
            Prefers a woman instructor
          </label>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button onClick={() => setIsCreateOpen(false)} variant="secondary">
              Cancel
            </Button>
            <Button isLoading={isSaving} type="submit">
              Create enquiry
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(lostTarget)}
        onClose={() => setLostTarget(null)}
        title="Mark enquiry lost"
      >
        <form className="space-y-4" noValidate onSubmit={handleMarkLost}>
          <Textarea
            error={lostError}
            label="Lost reason"
            onChange={(event) => setLostReason(event.target.value)}
            required
            rows={3}
            value={lostReason}
          />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button onClick={() => setLostTarget(null)} variant="secondary">
              Cancel
            </Button>
            <Button isLoading={isSaving} type="submit" variant="danger">
              Mark lost
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
