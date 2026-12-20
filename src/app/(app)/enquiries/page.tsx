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

const ENQUIRIES_EVENT_TYPES: readonly LiveEventType[] = [
  "enquiry.created",
  "learner.converted",
  "lesson.booked",
];

const enquirySchema = z.object({
  name: z.string().trim().min(1, "Enter a name."),
  phone: z.string().trim().min(1, "Enter a phone number."),
  source: z.enum(["CALL", "WALK_IN", "WHATSAPP"]),
  vehicleType: z.enum(["CAR", "SCOOTER"]),
  llrIssueDate: z.string().optional(),
  pickupAddress: z.string().optional(),
  prefersWomanInstructor: z.boolean(),
});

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
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; phone?: string }>({});
  const [source, setSource] = useState<"CALL" | "WALK_IN" | "WHATSAPP">("CALL");
  const [vehicleType, setVehicleType] = useState<"CAR" | "SCOOTER">("CAR");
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
      llrIssueDate: llrIssueDate ? toIstIsoFromDateInput(llrIssueDate) : undefined,
      pickupAddress: pickupAddress || undefined,
      prefersWomanInstructor,
    });
    if (!parsed.success) {
      const nextErrors: { name?: string; phone?: string } = {};
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === "name") nextErrors.name = issue.message;
        if (issue.path[0] === "phone") nextErrors.phone = issue.message;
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
            className="font-medium text-primary hover:underline"
            href={`/learners/${enquiry.learnerId}`}
          >
            {enquiry.name}
          </Link>
          <p className="text-xs text-slate-600 tabular-nums">{enquiry.phone}</p>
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
            <p className="text-xs font-medium text-indigo-700">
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
      render: (enquiry) => enquiry.lostReason ?? "—",
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (enquiry) => (
        <div className="flex justify-end gap-2">
          {enquiry.status === "NEW" ? (
            <Link
              className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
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
                        className="font-semibold text-primary hover:underline"
                        href={`/learners/${enquiry.learnerId}`}
                      >
                        {enquiry.name}
                      </Link>
                      <p className="text-xs text-slate-600 tabular-nums">{enquiry.phone}</p>
                    </div>
                    <StatusBadge status={enquiry.status} />
                  </div>
                  <p className="text-xs text-slate-600 tabular-nums">
                    {formatEnumLabel(enquiry.source)} · {formatDateTimeIST(enquiry.createdAt)}
                  </p>
                  {enquiry.interestedCourseName ? (
                    <p className="text-xs font-medium text-indigo-700">
                      Next course: {enquiry.interestedCourseName}
                    </p>
                  ) : null}
                  {enquiry.lostReason ? (
                    <p className="text-xs text-slate-700">Lost reason: {enquiry.lostReason}</p>
                  ) : null}
                  {enquiry.status !== "LOST" && enquiry.status !== "CONVERTED" ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {enquiry.status === "NEW" ? (
                        <Link
                          className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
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
            label="Phone"
            onChange={(event) => setPhone(event.target.value)}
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
            label="Learner's licence issue date (optional)"
            onChange={(event) => setLlrIssueDate(event.target.value)}
            type="date"
            value={llrIssueDate}
          />
          <Input
            label="Pickup address (optional)"
            onChange={(event) => setPickupAddress(event.target.value)}
            value={pickupAddress}
          />
          <label className="flex min-h-11 items-center gap-3 text-sm text-slate-800">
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
