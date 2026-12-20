"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Download, Share2 } from "lucide-react";
import {
  createReportShareLink,
  exportKpis,
  getAlerts,
  getCourses,
  getInstructors,
  getKpis,
  getLearners,
  getLessons,
  getPublicSchoolProfile,
  getUsers,
  getVehicles,
  type Alert,
  type Kpis,
  type Lesson,
} from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { KpiCard } from "@/components/ui/kpi-card";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Spinner } from "@/components/ui/spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, type TableColumn } from "@/components/ui/table";
import {
  formatDateInputIST,
  formatEnumLabel,
  formatRupees,
  formatSchoolToastPrefix,
  formatTimeIST,
  formatVehicleLabel,
  getIstDayRange,
} from "@/lib/format";
import { useLiveEvents, useLiveToast } from "@/lib/use-live-events";
import { buildDebtorWhatsAppUrl } from "@/lib/whatsapp";

type Range = "today" | "week" | "month";

const rangeLabels: Record<Range, string> = {
  today: "Today",
  week: "This week",
  month: "This month",
};

function formatPercentRate(value: number): string {
  const normalized = value <= 1 ? value * 100 : value;
  return `${Math.round(normalized)}%`;
}

function getAlertHref(alert: Alert): string {
  if (alert.type === "LLR_EXPIRING") return `/learners/${alert.refId}`;
  return `/vehicles/${alert.refId}`;
}

export default function DashboardPage() {
  const showToast = useLiveToast();
  const schoolNameRef = useRef<string | undefined>(undefined);
  const [schoolName, setSchoolName] = useState<string | undefined>(undefined);
  const [schoolPhone, setSchoolPhone] = useState<string | undefined>(undefined);
  const [learnerPhoneById, setLearnerPhoneById] = useState<Record<string, string>>({});
  const [range, setRange] = useState<Range>("week");
  const [kpis, setKpis] = useState<Kpis | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [todayLessons, setTodayLessons] = useState<Lesson[]>([]);
  const [setupCounts, setSetupCounts] = useState<{
    courses: number;
    vehicles: number;
    instructors: number;
    staff: number;
  } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [isSharingReport, setIsSharingReport] = useState(false);
  const [shareReportUrl, setShareReportUrl] = useState<string | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (silent = false) => {
      if (!silent) {
        setIsLoading(true);
        setError(null);
      }

      const todayRange = getIstDayRange(formatDateInputIST(new Date()));
      const [
        kpisResult,
        alertsResult,
        lessonsResult,
        coursesResult,
        vehiclesResult,
        instructorsResult,
        usersResult,
        learnersResult,
        schoolResult,
      ] = await Promise.all([
        getKpis(range),
        getAlerts(),
        getLessons({ from: todayRange.from, to: todayRange.to }),
        getCourses(),
        getVehicles(),
        getInstructors(),
        getUsers(),
        getLearners(),
        getPublicSchoolProfile(),
      ]);

      if ("data" in schoolResult) {
        schoolNameRef.current = schoolResult.data.name;
        setSchoolName(schoolResult.data.name);
        setSchoolPhone(schoolResult.data.phone);
      }

      if ("data" in learnersResult) {
        setLearnerPhoneById(
          Object.fromEntries(learnersResult.data.items.map((item) => [item.id, item.phone]))
        );
      }

      if ("error" in kpisResult) {
        if (!silent) setError(kpisResult.error.error.message);
      } else {
        setKpis(kpisResult.data);
      }

      if ("error" in alertsResult) {
        if (!silent) setError(alertsResult.error.error.message);
      } else {
        setAlerts(alertsResult.data.items);
      }

      if ("data" in lessonsResult) {
        setTodayLessons(lessonsResult.data.items);
      }

      if (
        "data" in coursesResult &&
        "data" in vehiclesResult &&
        "data" in instructorsResult &&
        "data" in usersResult
      ) {
        setSetupCounts({
          courses: coursesResult.data.items.length,
          vehicles: vehiclesResult.data.items.length,
          instructors: instructorsResult.data.items.length,
          staff: usersResult.data.items.filter((user) => user.role === "STAFF").length,
        });
      }

      if (!silent) {
        setIsLoading(false);
      }
    },
    [range]
  );

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useLiveEvents(
    "*",
    (event) => {
      loadDashboard(true);
      if (
        event.type === "vehicle.status_changed" &&
        event.message.toLowerCase().includes("broke down")
      ) {
        showToast(`${formatSchoolToastPrefix(schoolNameRef.current)}: ${event.message}`, "error");
      }
    },
    () => {
      loadDashboard(true);
    }
  );

  async function handleExport() {
    setError(null);
    setIsExporting(true);
    const result = await exportKpis(range);
    setIsExporting(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }

    const file = new Blob([result.data], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `firstgear-kpis-${range}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleShareReport() {
    setError(null);
    setCopiedReport(false);
    setIsSharingReport(true);
    const result = await createReportShareLink(range);
    setIsSharingReport(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    const url = result.data.url.startsWith("http")
      ? result.data.url
      : `${window.location.origin}${result.data.url}`;
    setShareReportUrl(url);
  }

  const debtorColumns: TableColumn<Kpis["topDebtors"][number]>[] = [
    {
      key: "name",
      header: "Learner",
      render: (row) => (
        <Link
          className="font-medium text-[#E45732] hover:underline"
          href={`/learners/${row.learnerId}`}
        >
          {row.name}
        </Link>
      ),
    },
    {
      key: "balance",
      header: "Due",
      align: "right",
      render: (row) => <span className="font-semibold">{formatRupees(row.balance)}</span>,
    },
    {
      key: "remind",
      header: "Action",
      align: "right",
      render: (row) => {
        const waUrl = buildDebtorWhatsAppUrl({
          phone: learnerPhoneById[row.learnerId] ?? "",
          learnerName: row.name,
          balance: row.balance,
          schoolName,
          schoolPhone,
        });
        return waUrl ? (
          <a
            className="inline-flex items-center justify-center rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-900 transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary whitespace-nowrap"
            href={waUrl}
            rel="noopener noreferrer"
            target="_blank"
          >
            Remind
          </a>
        ) : (
          <span className="text-xs text-[#4B5563]">No phone</span>
        );
      },
    },
  ];

  const totalInstructorHours = kpis
    ? kpis.instructorHours.reduce((total, item) => total + item.hours, 0)
    : 0;
  const maxInstructorHours = kpis
    ? Math.max(1, ...kpis.instructorHours.map((item) => item.hours))
    : 1;
  const maxCourseIncome = kpis
    ? Math.max(1, ...kpis.incomeByCourse.map((item) => Number.parseFloat(item.amount) || 0))
    : 1;
  const maxVehicleCost = kpis
    ? Math.max(1, ...kpis.costPerVehicle.map((item) => Number.parseFloat(item.cost) || 0))
    : 1;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        action={
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="block">
              <span className="sr-only">Dashboard range</span>
              <select
                className="h-11 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]"
                onChange={(event) => setRange(event.target.value as Range)}
                value={range}
              >
                {(Object.keys(rangeLabels) as Range[]).map((item) => (
                  <option key={item} value={item}>
                    {rangeLabels[item]}
                  </option>
                ))}
              </select>
            </label>
            <Button isLoading={isSharingReport} onClick={handleShareReport} variant="secondary">
              <Share2 aria-hidden="true" className="size-4" />
              Share report
            </Button>
            <Button isLoading={isExporting} onClick={handleExport} variant="secondary">
              <Download aria-hidden="true" className="size-4" />
              Export CSV
            </Button>
          </div>
        }
        description={`${formatSchoolToastPrefix(schoolName)} live operational KPIs, vehicle costs, dues, and alerts.`}
        title="Owner dashboard"
      />

      {error ? (
        <ErrorBanner
          message={error}
          onDismiss={() => setError(null)}
          title="Dashboard unavailable"
        />
      ) : null}

      {isLoading ? (
        <div className="flex min-h-64 items-center justify-center">
          <Spinner label="Loading dashboard" size="large" />
        </div>
      ) : (
        <div className="space-y-6">
          {setupCounts &&
          (setupCounts.courses === 0 ||
            setupCounts.vehicles === 0 ||
            setupCounts.instructors === 0 ||
            setupCounts.staff === 0) ? (
            <Card className="border-l-4 border-l-[#E45732] bg-[#FDF2EE]/40">
              <h2 className="text-base font-semibold text-[#111111]">
                Finish setting up your school
              </h2>
              <p className="mt-1 text-sm text-[#4B5563]">
                Complete these steps before booking your first lessons.
              </p>
              <ul className="mt-4 divide-y divide-indigo-100 rounded-lg border border-indigo-100 bg-white">
                {[
                  {
                    label: "Add your first course",
                    done: setupCounts.courses > 0,
                    href: "/courses",
                    cta: "Add courses",
                  },
                  {
                    label: "Add your first car or scooter",
                    done: setupCounts.vehicles > 0,
                    href: "/vehicles",
                    cta: "Add vehicles",
                  },
                  {
                    label: "Add your first instructor",
                    done: setupCounts.instructors > 0,
                    href: "/instructors",
                    cta: "Add instructors",
                  },
                  {
                    label: "Add your first office staff",
                    done: setupCounts.staff > 0,
                    href: "/users?role=STAFF",
                    cta: "Add staff",
                  },
                ].map((item) => (
                  <li
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                    key={item.href}
                  >
                    <span
                      className={
                        item.done ? "text-[#4B5563] line-through" : "font-medium text-[#111111]"
                      }
                    >
                      {item.label}
                    </span>
                    {item.done ? (
                      <Badge variant="success">Done</Badge>
                    ) : (
                      <Link
                        className="text-xs font-semibold text-[#E45732] hover:underline"
                        href={item.href}
                      >
                        {item.cta}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          {kpis ? (
            <div className="clutch-stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              <KpiCard detail={rangeLabels[range]} title="Lessons" value={kpis.lessonsCount} />
              <KpiCard
                detail="Completed lessons"
                title="Instructor hours"
                value={`${totalInstructorHours.toFixed(1)} hrs`}
              />
              <KpiCard
                detail="Payments received"
                title="Total income"
                value={formatRupees(kpis.totalIncome)}
              />
              <KpiCard
                detail="Unpaid invoice balance"
                title="Total dues"
                value={formatRupees(kpis.duesTotal)}
              />
              <KpiCard
                detail="Attempt 1 pass rate"
                emptyText={kpis.firstTryPassRate === null ? "No tests in this period" : undefined}
                title="First-try pass"
                value={
                  kpis.firstTryPassRate === null
                    ? null
                    : formatPercentRate(kpis.firstTryPassRate)
                }
              />
              <KpiCard
                detail="Converted enquiries"
                emptyText={
                  kpis.enquiryConversion === null ? "No enquiries in this period" : undefined
                }
                title="Conversion rate"
                value={
                  kpis.enquiryConversion === null
                    ? null
                    : formatPercentRate(kpis.enquiryConversion)
                }
              />
            </div>
          ) : (
            <EmptyState description="There is no KPI data for this range." title="No KPI data" />
          )}

          <div className="clutch-stagger grid gap-6 xl:grid-cols-2">
            <Card>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#111111]">Attention alerts</h2>
                {alerts.length ? (
                  <Badge
                    variant={
                      alerts.some((item) => item.type === "BREAKDOWN") ? "danger" : "warning"
                    }
                  >
                    {alerts.length}
                  </Badge>
                ) : null}
              </div>
              {alerts.length ? (
                <ul className="mt-4 space-y-3">
                  {alerts.map((alert) => {
                    const isBreakdown = alert.type === "BREAKDOWN";
                    return (
                      <li
                        className={`rounded-lg border border-l-4 p-3 ${
                          isBreakdown
                            ? "border-red-200 border-l-red-600 bg-red-50 text-red-800"
                            : "border-amber-200 border-l-amber-500 bg-amber-50 text-amber-900"
                        }`}
                        key={`${alert.type}-${alert.refId}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge variant={isBreakdown ? "danger" : "warning"}>
                            {formatEnumLabel(alert.type)}
                          </Badge>
                          <Link
                            className={`text-xs font-semibold underline ${
                              isBreakdown ? "text-red-900" : "text-amber-950"
                            }`}
                            href={getAlertHref(alert)}
                          >
                            Inspect
                          </Link>
                        </div>
                        <p
                          className={`mt-1.5 text-sm font-medium ${
                            isBreakdown ? "text-red-900" : "text-amber-950"
                          }`}
                        >
                          {alert.message}
                        </p>
                        {alert.vehicleName && alert.vehicleRegistration ? (
                          <p
                            className={`mt-0.5 text-xs tabular-nums ${
                              isBreakdown ? "text-red-800" : "text-amber-800"
                            }`}
                          >
                            {formatVehicleLabel(alert.vehicleName, alert.makeModel)} ·{" "}
                            {alert.vehicleRegistration}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="mt-4">
                  <EmptyState
                    description="No vehicle breakdown, insurance, service, or LLR expiry alerts."
                    title="No active alerts"
                  />
                </div>
              )}
            </Card>

            <Card>
              <h2 className="text-base font-semibold text-[#111111]">Top debtors</h2>
              {kpis?.topDebtors.length ? (
                <div className="mt-4">
                  <Table
                    columns={debtorColumns}
                    getRowKey={(row) => row.learnerId}
                    rows={kpis.topDebtors}
                  />
                </div>
              ) : (
                <div className="mt-4">
                  <EmptyState description="No learner balances are outstanding." title="No dues" />
                </div>
              )}
            </Card>
          </div>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-[#111111]">Today&apos;s lessons</h2>
                <Badge variant="neutral">{todayLessons.length}</Badge>
              </div>
              <Link className="text-xs font-medium text-[#E45732] hover:underline" href="/lessons">
                Open timetable
              </Link>
            </div>
            {todayLessons.length ? (
              <ul className="mt-4 divide-y divide-[#E5E7EB]">
                {todayLessons.map((lesson) => (
                  <li
                    className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                    key={lesson.id}
                  >
                    <div>
                      <p className="text-sm font-medium text-[#111111] tabular-nums">
                        {formatTimeIST(lesson.startsAt)} – {formatTimeIST(lesson.endsAt)} ·{" "}
                        {lesson.learnerName}
                      </p>
                      <p className="text-xs text-[#4B5563]">
                        {lesson.instructorName} ·{" "}
                        {formatVehicleLabel(lesson.vehicleName, lesson.makeModel)}
                      </p>
                      <p className="text-xs text-[#4B5563] tabular-nums">
                        {lesson.vehicleRegistration}
                      </p>
                    </div>
                    <StatusBadge status={lesson.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-4">
                <EmptyState
                  description="Lessons booked for today will appear here live."
                  title="No lessons today"
                />
              </div>
            )}
          </Card>

          <div className="clutch-stagger grid gap-6 lg:grid-cols-3">
            <Card>
              <h2 className="text-base font-semibold text-[#111111]">Income by course</h2>
              {kpis?.incomeByCourse.length ? (
                <ul className="mt-4 space-y-3">
                  {kpis.incomeByCourse.map((course) => {
                    const numeric = Number.parseFloat(course.amount) || 0;
                    const widthPct = Math.max(4, Math.round((numeric / maxCourseIncome) * 100));
                    return (
                      <li key={course.courseName}>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-medium text-[#111827]">
                            {course.courseName}
                          </span>
                          <span className="font-semibold text-[#111111] tabular-nums">
                            {formatRupees(course.amount)}
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full rounded bg-[#F8F9FB]">
                          <div
                            className="h-2 rounded bg-[#E45732]"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="mt-4">
                  <EmptyState
                    description="No course payments recorded in this range."
                    title="No course income"
                  />
                </div>
              )}
            </Card>

            <Card>
              <h2 className="text-base font-semibold text-[#111111]">Instructor hours</h2>
              {kpis?.instructorHours.length ? (
                <ul className="mt-4 space-y-3">
                  {kpis.instructorHours.map((item) => {
                    const widthPct = Math.max(
                      4,
                      Math.round((item.hours / maxInstructorHours) * 100)
                    );
                    return (
                      <li key={item.instructorId}>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-medium text-[#111827]">{item.name}</span>
                          <span className="font-semibold text-[#111111] tabular-nums">
                            {item.hours.toFixed(1)} hrs
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full rounded bg-[#F8F9FB]">
                          <div
                            className="h-2 rounded bg-[#FDF2EE]0"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="mt-4">
                  <EmptyState
                    description="No completed lesson hours in this range."
                    title="No instructor hours"
                  />
                </div>
              )}
            </Card>

            <Card>
              <h2 className="text-base font-semibold text-[#111111]">Cost per vehicle</h2>
              {kpis?.costPerVehicle.length ? (
                <ul className="mt-4 space-y-3">
                  {kpis.costPerVehicle.map((item) => {
                    const numeric = Number.parseFloat(item.cost) || 0;
                    const widthPct = Math.max(4, Math.round((numeric / maxVehicleCost) * 100));
                    return (
                      <li key={item.vehicleId}>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div>
                            <Link
                              className="block truncate font-medium text-[#E45732] hover:underline"
                              href={`/vehicles/${item.vehicleId}`}
                            >
                              {formatVehicleLabel(item.vehicleName, item.makeModel)}
                            </Link>
                            <span className="block text-xs text-[#4B5563] tabular-nums">
                              {item.registration}
                            </span>
                          </div>
                          <span className="font-semibold text-[#111111] tabular-nums">
                            {formatRupees(item.cost)} · {item.breakdowns}{" "}
                            {item.breakdowns === 1 ? "breakdown" : "breakdowns"}
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full rounded bg-[#F8F9FB]">
                          <div
                            className="h-2 rounded bg-slate-700"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="mt-4">
                  <EmptyState
                    description="No vehicle costs recorded in this range."
                    title="No vehicle costs"
                  />
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      <Modal
        isOpen={Boolean(shareReportUrl)}
        onClose={() => setShareReportUrl(null)}
        title={`Share ${rangeLabels[range].toLowerCase()} report`}
      >
        {shareReportUrl ? (
          <div className="space-y-4">
            <p className="text-sm text-[#4B5563]">
              This read-only summary link expires in 30 days. Individual learner names and dues are
              omitted for privacy.
            </p>
            <a
              className="block break-all text-sm font-medium text-primary underline"
              href={shareReportUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              {shareReportUrl}
            </a>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                onClick={() => {
                  navigator.clipboard?.writeText(shareReportUrl);
                  setCopiedReport(true);
                }}
                variant="secondary"
              >
                {copiedReport ? "Copied ✓" : "Copy link"}
              </Button>
              <Button onClick={() => setShareReportUrl(null)}>Done</Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
