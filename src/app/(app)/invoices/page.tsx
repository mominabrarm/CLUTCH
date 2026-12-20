"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { z } from "zod";
import {
  addInvoicePayment,
  createInvoice,
  getInvoice,
  getInvoices,
  getLearners,
  issueInvoice,
  type Invoice,
  type InvoiceStatus,
  type LearnerSummary,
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
import { Toast } from "@/components/ui/toast";
import { useLiveEvents, type LiveEventType } from "@/lib/use-live-events";
import { formatDateTimeIST, formatEnumLabel, formatRupees } from "@/lib/format";
import { positiveMoneySchema } from "@/lib/validation";
import { buildInvoiceWhatsAppUrl } from "@/lib/whatsapp";

const INVOICES_EVENT_TYPES: readonly LiveEventType[] = ["invoice.issued", "payment.recorded"];

const invoiceSchema = z.object({
  enrollmentId: z.string().min(1, "Choose an enrollment."),
  govtFeeAmount: positiveMoneySchema.optional(),
});
const paymentSchema = z.object({
  amount: positiveMoneySchema,
  method: z.enum(["CASH", "CARD", "UPI"]),
});

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [learners, setLearners] = useState<LearnerSummary[]>([]);
  const [status, setStatus] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState("");
  const [govtFeeAmount, setGovtFeeAmount] = useState("");
  const [createError, setCreateError] = useState<{ code?: string; message: string } | null>(null);
  const [govtFeeError, setGovtFeeError] = useState<string | undefined>(undefined);
  const [paymentTarget, setPaymentTarget] = useState<Invoice | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "CARD" | "UPI">("CASH");
  const [paymentError, setPaymentError] = useState<{ code?: string; message: string } | null>(null);
  const [paymentAmountError, setPaymentAmountError] = useState<string | undefined>(undefined);
  const [detailTarget, setDetailTarget] = useState<Invoice | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadInvoices = useCallback(
    async (silent = false) => {
      if (!silent) {
        setIsLoading(true);
        setError(null);
      }
      const [invoiceResult, learnerResult] = await Promise.all([
        getInvoices({ status: status ? (status as InvoiceStatus) : undefined }),
        getLearners(),
      ]);
      if ("error" in invoiceResult) {
        if (!silent) {
          setError({
            code: invoiceResult.error.error.code,
            message: invoiceResult.error.error.message,
          });
          setInvoices([]);
        }
      } else {
        setInvoices(invoiceResult.data.items);
        setDetailTarget((current) => {
          if (!current) return current;
          return invoiceResult.data.items.find((item) => item.id === current.id) ?? current;
        });
      }
      if ("data" in learnerResult) setLearners(learnerResult.data.items);
      if (!silent) {
        setIsLoading(false);
      }
    },
    [status]
  );

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices, refreshKey]);

  useLiveEvents(
    INVOICES_EVENT_TYPES,
    () => {
      loadInvoices(true);
    },
    () => {
      loadInvoices(true);
    }
  );

  async function handleCreateInvoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    setGovtFeeError(undefined);
    const parsed = invoiceSchema.safeParse({
      enrollmentId: selectedEnrollmentId,
      govtFeeAmount: govtFeeAmount.trim() || undefined,
    });
    if (!parsed.success) {
      const govtIssue = parsed.error.issues.find((issue) => issue.path[0] === "govtFeeAmount");
      if (govtIssue) setGovtFeeError(govtIssue.message);
      setCreateError({
        message: parsed.error.issues[0]?.message ?? "Check the invoice details.",
      });
      return;
    }

    setIsSaving(true);
    const result = await createInvoice(parsed.data);
    setIsSaving(false);
    if ("error" in result) {
      setCreateError({
        code: result.error.error.code,
        message: result.error.error.message,
      });
      return;
    }
    setIsCreateOpen(false);
    setSelectedEnrollmentId("");
    setGovtFeeAmount("");
    setDetailTarget(result.data);
    setSuccess("Draft invoice created.");
    setRefreshKey((value) => value + 1);
  }

  async function handleIssue(invoice: Invoice) {
    setError(null);
    setIsSaving(true);
    const result = await issueInvoice(invoice.id);
    setIsSaving(false);
    if ("error" in result) {
      setError({
        code: result.error.error.code,
        message: result.error.error.message,
      });
      return;
    }
    if (detailTarget?.id === invoice.id) {
      setDetailTarget(result.data);
    }
    setSuccess("Invoice issued.");
    setRefreshKey((value) => value + 1);
  }

  async function handlePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paymentTarget) return;
    setPaymentError(null);
    setPaymentAmountError(undefined);
    const parsed = paymentSchema.safeParse({ amount: paymentAmount, method: paymentMethod });
    if (!parsed.success) {
      const amountIssue = parsed.error.issues.find((issue) => issue.path[0] === "amount");
      if (amountIssue) setPaymentAmountError(amountIssue.message);
      setPaymentError({
        message: parsed.error.issues[0]?.message ?? "Check the payment details.",
      });
      return;
    }

    setIsSaving(true);
    const result = await addInvoicePayment(paymentTarget.id, parsed.data);
    setIsSaving(false);
    if ("error" in result) {
      setPaymentError({
        code: result.error.error.code,
        message: result.error.error.message,
      });
      return;
    }
    if (detailTarget?.id === paymentTarget.id) {
      setDetailTarget(result.data);
    }
    setPaymentTarget(null);
    setPaymentAmount("");
    setSuccess("Payment recorded.");
    setRefreshKey((value) => value + 1);
  }

  async function handleViewInvoice(invoice: Invoice) {
    setError(null);
    const result = await getInvoice(invoice.id);
    if ("error" in result) {
      setError({
        code: result.error.error.code,
        message: result.error.error.message,
      });
      return;
    }
    setDetailTarget(result.data);
  }

  const learnerPhoneById = useMemo(
    () => Object.fromEntries(learners.map((learner) => [learner.id, learner.phone])),
    [learners]
  );

  function renderWhatsAppAction(invoice: Invoice, compact = true) {
    const waUrl = buildInvoiceWhatsAppUrl({
      phone: learnerPhoneById[invoice.learnerId] ?? "",
      learnerName: invoice.learnerName,
      invoiceNumber: invoice.number,
      grandTotal: invoice.grandTotal,
      paidTotal: invoice.paidTotal,
      balance: invoice.balance,
      schoolName: invoice.schoolName,
      schoolPhone: invoice.schoolPhone,
    });
    if (!waUrl) return null;
    const sizeClasses = compact ? "px-3 py-1.5 text-xs" : "min-h-11 px-4 text-sm";
    return (
      <a
        className={`inline-flex items-center justify-center rounded-lg border border-emerald-300 bg-emerald-50 font-medium text-emerald-900 transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732] whitespace-nowrap ${sizeClasses}`}
        href={waUrl}
        rel="noopener noreferrer"
        target="_blank"
      >
        Send on WhatsApp
      </a>
    );
  }

  const columns: TableColumn<Invoice>[] = [
    {
      key: "number",
      header: "Invoice",
      render: (invoice) => (
        <button
          className="font-medium text-[#E45732] hover:underline tabular-nums"
          onClick={() => handleViewInvoice(invoice)}
          type="button"
        >
          {invoice.number}
        </button>
      ),
    },
    { key: "learner", header: "Learner", render: (invoice) => invoice.learnerName },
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
      render: (invoice) => (
        <span className="font-semibold text-[#111111]">{formatRupees(invoice.balance)}</span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (invoice) => (
        <div className="flex justify-end gap-2">
          <Button onClick={() => handleViewInvoice(invoice)} size="small" variant="secondary">
            View bill
          </Button>
          {renderWhatsAppAction(invoice)}
          {invoice.status === "DRAFT" ? (
            <Button isLoading={isSaving} onClick={() => handleIssue(invoice)} size="small">
              Issue
            </Button>
          ) : null}
          {invoice.status === "ISSUED" || invoice.status === "PART_PAID" ? (
            <Button
              onClick={() => {
                setPaymentError(null);
                setPaymentAmount(invoice.balance);
                setPaymentTarget(invoice);
              }}
              size="small"
              variant="secondary"
            >
              Record payment
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const schoolLines = detailTarget?.lines.filter((line) => line.isTaxable) ?? [];
  const govtLines = detailTarget?.lines.filter((line) => !line.isTaxable) ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        action={
          <Button
            onClick={() => {
              setCreateError(null);
              setIsCreateOpen(true);
            }}
          >
            Create draft invoice
          </Button>
        }
        description="Draft, issue, and collect payments with 18% GST and untaxed government licence fees."
        title="Invoices"
      />
      {error ? (
        <ErrorBanner code={error.code} message={error.message} onDismiss={() => setError(null)} />
      ) : null}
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
          {(["DRAFT", "ISSUED", "PART_PAID", "PAID"] as InvoiceStatus[]).map((item) => (
            <option key={item} value={item}>
              {formatEnumLabel(item)}
            </option>
          ))}
        </Select>
      </div>

      {isLoading ? (
        <div className="flex min-h-56 items-center justify-center">
          <Spinner label="Loading invoices" />
        </div>
      ) : invoices.length ? (
        <>
          <div className="hidden md:block">
            <Table columns={columns} getRowKey={(invoice) => invoice.id} rows={invoices} />
          </div>
          <ul className="space-y-3 md:hidden">
            {invoices.map((invoice) => (
              <li key={invoice.id}>
                <Card className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#111111] tabular-nums">{invoice.number}</p>
                      <p className="text-sm text-[#374151]">{invoice.learnerName}</p>
                      <p className="text-xs text-[#4B5563]">{invoice.courseName}</p>
                    </div>
                    <StatusBadge status={invoice.status} />
                  </div>
                  <div className="flex justify-between text-sm tabular-nums">
                    <span className="text-[#4B5563]">Total {formatRupees(invoice.grandTotal)}</span>
                    <span className="font-semibold text-[#111111]">
                      Due {formatRupees(invoice.balance)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      onClick={() => handleViewInvoice(invoice)}
                      size="small"
                      variant="secondary"
                    >
                      View bill
                    </Button>
                    {renderWhatsAppAction(invoice)}
                    {invoice.status === "DRAFT" ? (
                      <Button
                        isLoading={isSaving}
                        onClick={() => handleIssue(invoice)}
                        size="small"
                      >
                        Issue
                      </Button>
                    ) : null}
                    {invoice.status === "ISSUED" || invoice.status === "PART_PAID" ? (
                      <Button
                        onClick={() => {
                          setPaymentError(null);
                          setPaymentAmount(invoice.balance);
                          setPaymentTarget(invoice);
                        }}
                        size="small"
                        variant="secondary"
                      >
                        Record payment
                      </Button>
                    ) : null}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <EmptyState
          description="Invoices drafted or issued to learners will appear here."
          title="No invoices"
        />
      )}

      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create draft invoice"
      >
        <form className="space-y-4" onSubmit={handleCreateInvoice}>
          {createError ? (
            <ErrorBanner
              code={createError.code}
              message={createError.message}
              onDismiss={() => setCreateError(null)}
            />
          ) : null}
          <Select
            label="Enrollment"
            onChange={(event) => setSelectedEnrollmentId(event.target.value)}
            placeholder="Choose an enrollment"
            value={selectedEnrollmentId}
          >
            {learners.flatMap((learner) =>
              learner.activeEnrollment
                ? [
                    <option key={learner.activeEnrollment.id} value={learner.activeEnrollment.id}>
                      {learner.name} · {learner.activeEnrollment.courseName}
                    </option>,
                  ]
                : []
            )}
          </Select>
          <Input
            error={govtFeeError}
            inputMode="decimal"
            label="Government licence fee (INR, optional)"
            onChange={(event) => setGovtFeeAmount(event.target.value)}
            placeholder="e.g. 500.00"
            type="text"
            value={govtFeeAmount}
          />
          <p className="text-xs text-[#4B5563]">
            School course, extra lesson, refresher, and licence-service lines are taxed at 18% GST.
            Government licence fees are untaxed and listed separately.
          </p>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button onClick={() => setIsCreateOpen(false)} variant="secondary">
              Cancel
            </Button>
            <Button isLoading={isSaving} type="submit">
              Create draft
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(paymentTarget)}
        onClose={() => setPaymentTarget(null)}
        title="Record payment"
      >
        {paymentTarget ? (
          <form className="space-y-4" onSubmit={handlePayment}>
            <p className="text-sm text-[#4B5563] tabular-nums">
              Invoice {paymentTarget.number} · Balance due:{" "}
              <span className="font-semibold text-[#111111]">
                {formatRupees(paymentTarget.balance)}
              </span>
            </p>
            {paymentError ? (
              <ErrorBanner
                code={paymentError.code}
                message={paymentError.message}
                onDismiss={() => setPaymentError(null)}
              />
            ) : null}
            <Input
              error={paymentAmountError}
              inputMode="decimal"
              label="Amount (INR)"
              onChange={(event) => setPaymentAmount(event.target.value)}
              required
              type="text"
              value={paymentAmount}
            />
            <Select
              label="Payment method"
              onChange={(event) => setPaymentMethod(event.target.value as "CASH" | "CARD" | "UPI")}
              value={paymentMethod}
            >
              <option value="CASH">Cash</option>
              <option value="CARD">Card</option>
              <option value="UPI">UPI</option>
            </Select>
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button onClick={() => setPaymentTarget(null)} variant="secondary">
                Cancel
              </Button>
              <Button isLoading={isSaving} type="submit">
                Save payment
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      <Modal
        isOpen={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget ? `Invoice ${detailTarget.number}` : "Invoice"}
      >
        {detailTarget ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#4B5563]">
                  {detailTarget.schoolName}
                </p>
                <p className="mt-0.5 text-xs text-[#4B5563]">
                  {[
                    detailTarget.schoolAddress,
                    detailTarget.schoolPhone,
                    detailTarget.schoolGstin ? `GSTIN ${detailTarget.schoolGstin}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p className="mt-1.5 text-base font-semibold text-[#111111]">
                  {detailTarget.learnerName}
                </p>
                <p className="text-xs text-[#4B5563]">{detailTarget.courseName}</p>
                {detailTarget.issuedAt ? (
                  <p className="mt-1 text-xs text-[#4B5563] tabular-nums">
                    Issued {formatDateTimeIST(detailTarget.issuedAt)}
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-[#4B5563]">Draft — not yet issued</p>
                )}
              </div>
              <StatusBadge status={detailTarget.status} />
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#4B5563]">
                School fee lines (Taxable · 18% GST)
              </h3>
              {schoolLines.length ? (
                <div className="mt-2 overflow-x-auto rounded-md border border-[#E5E7EB]">
                  <table className="min-w-full divide-y divide-[#E5E7EB] text-xs">
                    <thead className="bg-[#F8F9FB] text-[#4B5563]">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold">Item</th>
                        <th className="px-3 py-2 text-right font-semibold">Qty</th>
                        <th className="px-3 py-2 text-right font-semibold">Rate</th>
                        <th className="px-3 py-2 text-right font-semibold">GST</th>
                        <th className="px-3 py-2 text-right font-semibold">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] tabular-nums">
                      {schoolLines.map((line, index) => (
                        <tr key={`${line.lineType}-${index}`}>
                          <td className="px-3 py-2 text-[#111111]">{line.description}</td>
                          <td className="px-3 py-2 text-right text-[#374151]">{line.quantity}</td>
                          <td className="px-3 py-2 text-right text-[#374151]">
                            {formatRupees(line.unitPrice)}
                          </td>
                          <td className="px-3 py-2 text-right text-[#374151]">
                            {formatRupees(line.gstAmount)}
                          </td>
                          <td className="px-3 py-2 text-right font-medium text-[#111111]">
                            {formatRupees(line.lineTotal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-2 text-xs text-[#4B5563]">No school fee lines.</p>
              )}
              <dl className="mt-2 grid grid-cols-2 gap-1 text-xs tabular-nums">
                <dt className="text-[#4B5563]">Taxable subtotal</dt>
                <dd className="text-right font-medium text-[#111111]">
                  {formatRupees(detailTarget.taxableSubtotal)}
                </dd>
                <dt className="text-[#4B5563]">GST total (18%)</dt>
                <dd className="text-right font-medium text-[#111111]">
                  {formatRupees(detailTarget.gstTotal)}
                </dd>
              </dl>
            </div>

            <div className="border-t border-[#E5E7EB] pt-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#4B5563]">
                Government licence fees (Untaxed)
              </h3>
              {govtLines.length ? (
                <ul className="mt-2 divide-y divide-[#E5E7EB]">
                  {govtLines.map((line, index) => (
                    <li
                      className="flex justify-between gap-4 py-1.5 text-xs tabular-nums"
                      key={`${line.lineType}-${index}`}
                    >
                      <span className="text-[#111827]">{line.description}</span>
                      <span className="font-medium text-[#111111]">
                        {formatRupees(line.lineTotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-[#4B5563]">No government licence fees.</p>
              )}
              <dl className="mt-2 grid grid-cols-2 gap-1 text-xs tabular-nums">
                <dt className="text-[#4B5563]">Government fee total</dt>
                <dd className="text-right font-medium text-[#111111]">
                  {formatRupees(detailTarget.govtFeeTotal)}
                </dd>
              </dl>
            </div>

            <dl className="grid grid-cols-2 gap-2 rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] p-3 text-sm tabular-nums">
              <dt className="font-semibold text-[#111111]">Grand total</dt>
              <dd className="text-right font-semibold text-[#111111]">
                {formatRupees(detailTarget.grandTotal)}
              </dd>
              <dt className="text-[#4B5563]">Payments received</dt>
              <dd className="text-right font-medium text-[#111111]">
                {formatRupees(detailTarget.paidTotal)}
              </dd>
              <dt className="border-t border-[#E5E7EB] pt-2 font-semibold text-[#111111]">
                Balance due
              </dt>
              <dd className="border-t border-[#E5E7EB] pt-2 text-right font-semibold text-[#111111]">
                {formatRupees(detailTarget.balance)}
              </dd>
            </dl>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#4B5563]">
                Payments
              </p>
              {detailTarget.payments.length ? (
                <ul className="mt-2 divide-y divide-[#E5E7EB]">
                  {detailTarget.payments.map((payment, index) => (
                    <li
                      className="flex justify-between gap-4 py-1.5 text-xs text-[#374151] tabular-nums"
                      key={`${payment.paidAt}-${index}`}
                    >
                      <span>
                        {formatEnumLabel(payment.method)} · {formatDateTimeIST(payment.paidAt)}
                      </span>
                      <span className="font-medium text-[#111111]">
                        {formatRupees(payment.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-[#4B5563]">No payments recorded yet.</p>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-[#E5E7EB] pt-3">
              {renderWhatsAppAction(detailTarget, false)}
              {detailTarget.status === "DRAFT" ? (
                <Button isLoading={isSaving} onClick={() => handleIssue(detailTarget)}>
                  Issue invoice
                </Button>
              ) : null}
              {detailTarget.status === "ISSUED" || detailTarget.status === "PART_PAID" ? (
                <Button
                  onClick={() => {
                    setPaymentError(null);
                    setPaymentAmount(detailTarget.balance);
                    setPaymentTarget(detailTarget);
                  }}
                >
                  Record payment
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
