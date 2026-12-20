"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { getSharedReport, type SharedOwnerReport } from "@/lib/api-client";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { KpiCard } from "@/components/ui/kpi-card";
import { PageHeader } from "@/components/ui/page-header";
import { Spinner } from "@/components/ui/spinner";
import { formatDateTimeIST, formatRupees, formatVehicleLabel } from "@/lib/format";

const RANGE_LABELS = {
  today: "Today",
  week: "This week",
  month: "This month",
} as const;

function formatPercentRate(value: number): string {
  return `${Math.round((value <= 1 ? value * 100 : value))}%`;
}

export default function SharedReportPage() {
  const params = useParams<{ token: string }>();
  const [report, setReport] = useState<SharedOwnerReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function load() {
      const result = await getSharedReport(params.token);
      if (!isMounted) return;
      if ("error" in result) {
        setError(result.error.error.message);
      } else {
        setReport(result.data);
      }
      setIsLoading(false);
    }
    load();
    return () => {
      isMounted = false;
    };
  }, [params.token]);

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Spinner label="Loading shared report" />
      </main>
    );
  }

  if (error || !report) {
    return (
      <main className="mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6">
        <PageHeader description="Read-only owner report" title="Report unavailable" />
        {error ? <ErrorBanner message={error} tone="warning" /> : null}
        <EmptyState
          description="Ask the school owner for a fresh report link."
          title="Link invalid or expired"
        />
      </main>
    );
  }

  const { summary } = report;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <PageHeader
        description={`${report.schoolName} · ${RANGE_LABELS[report.range]} · Updated ${formatDateTimeIST(report.generatedAt)}`}
        title="School summary report"
      />

      <div className="clutch-stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard detail={RANGE_LABELS[report.range]} title="Lessons" value={summary.lessonsCount} />
        <KpiCard detail="Payments received" title="Income" value={formatRupees(summary.totalIncome)} />
        <KpiCard detail="Pending balances" title="Dues" value={formatRupees(summary.duesTotal)} />
        <KpiCard
          detail="Attempt 1"
          emptyText={summary.firstTryPassRate === null ? "No tests in this period" : undefined}
          title="First-try pass"
          value={
            summary.firstTryPassRate === null
              ? null
              : formatPercentRate(summary.firstTryPassRate)
          }
        />
        <KpiCard
          detail="Enquiry → learner"
          emptyText={
            summary.enquiryConversion === null ? "No enquiries in this period" : undefined
          }
          title="Conversion"
          value={
            summary.enquiryConversion === null
              ? null
              : formatPercentRate(summary.enquiryConversion)
          }
        />
      </div>

      <div className="clutch-stagger grid gap-6 md:grid-cols-2">
        <Card>
          <h2 className="text-base font-semibold text-[#111111]">Income by course</h2>
          {summary.incomeByCourse.length ? (
            <ul className="mt-3 divide-y divide-[#E5E7EB]">
              {summary.incomeByCourse.map((row) => (
                <li className="flex items-center justify-between py-2 text-sm" key={row.courseName}>
                  <span className="text-[#374151]">{row.courseName}</span>
                  <span className="font-semibold text-[#111111] tabular-nums">
                    {formatRupees(row.amount)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-3">
              <EmptyState
                description="No course payments recorded in this period."
                title="No course income"
              />
            </div>
          )}
        </Card>
        <Card>
          <h2 className="text-base font-semibold text-[#111111]">Cost per vehicle</h2>
          {summary.costPerVehicle.length ? (
            <ul className="mt-3 divide-y divide-[#E5E7EB]">
              {summary.costPerVehicle.map((row) => (
                <li className="flex items-center justify-between py-2 text-sm" key={row.vehicleId}>
                  <span className="text-[#374151]">
                    {formatVehicleLabel(row.vehicleName, row.makeModel)}
                  </span>
                  <span className="font-semibold text-[#111111] tabular-nums">
                    {formatRupees(row.cost)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-3">
              <EmptyState
                description="No vehicle costs recorded in this period."
                title="No vehicle costs"
              />
            </div>
          )}
        </Card>
      </div>
    </main>
  );
}
