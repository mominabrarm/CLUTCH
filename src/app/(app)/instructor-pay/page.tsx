"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getInstructorPay, type InstructorPayItem, type InstructorPayPeriod } from "@/lib/api-client";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { PageHeader } from "@/components/ui/page-header";
import { Spinner } from "@/components/ui/spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, type TableColumn } from "@/components/ui/table";
import { formatRupees } from "@/lib/format";

export default function InstructorPayPage() {
  const [activeTab, setActiveTab] = useState<"thisMonth" | "lastMonth">("thisMonth");
  const [thisMonth, setThisMonth] = useState<InstructorPayPeriod | null>(null);
  const [lastMonth, setLastMonth] = useState<InstructorPayPeriod | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPay = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const result = await getInstructorPay();
    if ("error" in result) {
      setError(result.error.error.message);
    } else {
      setThisMonth(result.data.thisMonth);
      setLastMonth(result.data.lastMonth);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadPay();
  }, [loadPay]);

  const currentPeriod = activeTab === "thisMonth" ? thisMonth : lastMonth;

  const columns: TableColumn<InstructorPayItem>[] = [
    { key: "name", header: "Instructor", render: (row) => row.name },
    {
      key: "status",
      header: "Status",
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: "lessons",
      header: "Completed / no-show",
      align: "right",
      render: (row) => (
        <span className="tabular-nums">
          {row.completedCount} / {row.noShowCount}
        </span>
      ),
    },
    {
      key: "hours",
      header: "Taught hours",
      align: "right",
      render: (row) => <span className="tabular-nums">{row.hours.toFixed(2)} hrs</span>,
    },
    {
      key: "rate",
      header: "Rate (₹/hr)",
      align: "right",
      render: (row) => <span className="tabular-nums">{formatRupees(row.hourlyRate)}</span>,
    },
    {
      key: "pay",
      header: "Total pay",
      align: "right",
      render: (row) => (
        <span className="font-semibold text-[#111111] tabular-nums">{formatRupees(row.pay)}</span>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        action={
          <Link
            className="inline-flex min-h-11 items-center rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-semibold text-[#111111] transition-colors hover:bg-[#F8F9FB]"
            href="/instructors"
          >
            Edit hourly rates
          </Link>
        }
        description="Completed hours × hourly rate. No-shows count as taught; cancellations do not."
        title="Instructor pay"
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

      <div className="flex flex-wrap gap-2">
        <button
          aria-pressed={activeTab === "thisMonth"}
          className={`min-h-10 rounded-xl border px-4 text-sm font-semibold transition-colors ${
            activeTab === "thisMonth"
              ? "border-[#E45732] bg-[#E45732] text-white"
              : "border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F8F9FB]"
          }`}
          onClick={() => setActiveTab("thisMonth")}
          type="button"
        >
          This month{thisMonth ? ` (${thisMonth.label})` : ""}
        </button>
        <button
          aria-pressed={activeTab === "lastMonth"}
          className={`min-h-10 rounded-xl border px-4 text-sm font-semibold transition-colors ${
            activeTab === "lastMonth"
              ? "border-[#E45732] bg-[#E45732] text-white"
              : "border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F8F9FB]"
          }`}
          onClick={() => setActiveTab("lastMonth")}
          type="button"
        >
          Last month{lastMonth ? ` (${lastMonth.label})` : ""}
        </button>
      </div>

      {isLoading ? (
        <div className="flex min-h-56 items-center justify-center">
          <Spinner label="Calculating instructor pay" />
        </div>
      ) : currentPeriod && currentPeriod.items.length ? (
        <>
          <div className="clutch-stagger grid gap-4 sm:grid-cols-2">
            <Card>
              <p className="text-[13px] font-medium text-[#4B5563]">
                Total taught hours ({currentPeriod.label})
              </p>
              <p className="mt-1.5 text-2xl font-semibold text-[#111111] tabular-nums">
                {currentPeriod.totalHours.toFixed(2)} hrs
              </p>
            </Card>
            <Card>
              <p className="text-[13px] font-medium text-[#4B5563]">
                Total payroll ({currentPeriod.label})
              </p>
              <p className="mt-1.5 text-2xl font-semibold text-[#111111] tabular-nums">
                {formatRupees(currentPeriod.totalPay)}
              </p>
            </Card>
          </div>

          <div className="hidden sm:block">
            <Table
              columns={columns}
              getRowKey={(row) => row.instructorId}
              rows={currentPeriod.items}
            />
          </div>
          <ul className="space-y-3 sm:hidden">
            {currentPeriod.items.map((row) => (
              <li key={row.instructorId}>
                <Card className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#111111]">{row.name}</p>
                      <p className="text-xs text-[#4B5563] tabular-nums">
                        {row.hours.toFixed(2)} hrs × {formatRupees(row.hourlyRate)}/hr
                      </p>
                    </div>
                    <p className="font-semibold text-[#111111] tabular-nums">
                      {formatRupees(row.pay)}
                    </p>
                  </div>
                  <p className="text-xs text-[#4B5563] tabular-nums">
                    Completed: {row.completedCount} · No-shows: {row.noShowCount}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <EmptyState
          description="No instructor payroll records are available for this month."
          title="No pay data"
        />
      )}
    </div>
  );
}
