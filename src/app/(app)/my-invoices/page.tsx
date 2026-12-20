"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getAuthMe,
  getInvoices,
  getPublicSchoolProfile,
  type Invoice,
  type PublicSchoolProfile,
} from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { PageHeader } from "@/components/ui/page-header";
import { Spinner } from "@/components/ui/spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDateTimeIST, formatRupees } from "@/lib/format";
import { useLiveEvents, type LiveEventType } from "@/lib/use-live-events";

const MY_INVOICES_EVENT_TYPES: readonly LiveEventType[] = ["invoice.issued", "payment.recorded"];

export default function MyInvoicesPage() {
  const [schoolProfile, setSchoolProfile] = useState<PublicSchoolProfile | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadInvoices = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoading(true);
    }
    const [session, schoolResult] = await Promise.all([getAuthMe(), getPublicSchoolProfile()]);
    if ("data" in schoolResult) {
      setSchoolProfile(schoolResult.data);
    }
    if ("error" in session) {
      if (!silent) {
        setError(session.error.error.message);
        setIsLoading(false);
      }
      return;
    }

    const result = await getInvoices({ learnerId: session.data.learnerId });
    if ("error" in result) {
      if (!silent) {
        setError(result.error.error.message);
        setInvoices([]);
      }
    } else {
      setInvoices(result.data.items);
    }
    if (!silent) {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  useLiveEvents(
    MY_INVOICES_EVENT_TYPES,
    () => {
      loadInvoices(true);
    },
    () => {
      loadInvoices(true);
    }
  );

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        description={
          schoolProfile
            ? `Your school: ${schoolProfile.name} · ${schoolProfile.phone}`
            : "School fee lines with 18% GST, untaxed government licence fees, payments, and balance due."
        }
        title="My bills"
      />
      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {isLoading ? (
        <div className="flex min-h-56 items-center justify-center">
          <Spinner label="Loading bills" />
        </div>
      ) : invoices.length ? (
        <ul className="space-y-4">
          {invoices.map((invoice) => {
            const schoolLines = invoice.lines.filter((line) => line.isTaxable);
            const govtLines = invoice.lines.filter((line) => !line.isTaxable);
            return (
              <li key={invoice.id}>
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                        {invoice.schoolName}
                        {invoice.schoolAddress ? ` · ${invoice.schoolAddress}` : ""}
                        {invoice.schoolPhone ? ` · ${invoice.schoolPhone}` : ""}
                        {invoice.schoolGstin ? ` · GSTIN ${invoice.schoolGstin}` : " · GSTIN —"}
                      </p>
                      <p className="mt-1 font-semibold text-slate-900 tabular-nums">
                        {invoice.number}
                      </p>
                      <p className="mt-0.5 text-sm text-slate-600">{invoice.courseName}</p>
                      {invoice.issuedAt ? (
                        <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                          Issued {formatDateTimeIST(invoice.issuedAt)}
                        </p>
                      ) : null}
                    </div>
                    <StatusBadge status={invoice.status} />
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                      School fee lines (18% GST)
                    </p>
                    <ul className="mt-2 divide-y divide-slate-100">
                      {schoolLines.map((line, index) => (
                        <li
                          className="flex items-center justify-between gap-4 py-2 text-sm"
                          key={`${line.lineType}-${index}`}
                        >
                          <span className="text-slate-800">
                            {line.description} ({line.quantity} × {formatRupees(line.unitPrice)} +
                            GST {formatRupees(line.gstAmount)})
                          </span>
                          <span className="font-medium text-slate-900 tabular-nums">
                            {formatRupees(line.lineTotal)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {govtLines.length ? (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                        Government licence fees (untaxed)
                      </p>
                      <ul className="mt-2 divide-y divide-slate-100">
                        {govtLines.map((line, index) => (
                          <li
                            className="flex items-center justify-between gap-4 py-2 text-sm"
                            key={`${line.lineType}-${index}`}
                          >
                            <span className="text-slate-800">{line.description}</span>
                            <span className="font-medium text-slate-900 tabular-nums">
                              {formatRupees(line.lineTotal)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  <dl className="grid grid-cols-2 gap-2 border-t border-slate-200 pt-3 text-sm tabular-nums">
                    <dt className="text-slate-600">Grand total</dt>
                    <dd className="text-right font-medium text-slate-900">
                      {formatRupees(invoice.grandTotal)}
                    </dd>
                    <dt className="text-slate-600">Paid</dt>
                    <dd className="text-right font-medium text-slate-900">
                      {formatRupees(invoice.paidTotal)}
                    </dd>
                    <dt className="font-semibold text-slate-900">Balance due</dt>
                    <dd className="text-right font-semibold text-slate-900">
                      {formatRupees(invoice.balance)}
                    </dd>
                  </dl>

                  {invoice.balance === "0.00" ? (
                    <div>
                      <Badge variant="success">Balance cleared</Badge>
                    </div>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          description={`Invoices from ${schoolProfile?.name ?? "your driving school"} will appear here.`}
          title="No bills"
        />
      )}
    </div>
  );
}
