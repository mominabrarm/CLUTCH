import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { IST_OFFSET_MS } from "@/lib/format";
import { calculateInstructorPay } from "@/lib/instructor-pay";
import type { CreateReportShareInput, KpiRange } from "@/server/analytics/schemas";
import { getPublicSchoolProfile } from "@/server/catalog/service";

const DAY_MS = 24 * 60 * 60 * 1000;
const SHARE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ZERO = new Prisma.Decimal("0");

type InstructorKpiRow = {
  instructorId: string;
  name: string;
  hours: number;
  lessonsCount: number;
};

type IncomeByCourseRow = {
  courseName: string;
  amount: string;
};

type DebtorRow = {
  learnerId: string;
  name: string;
  balance: string;
};

type VehicleCostRow = {
  vehicleId: string;
  registration: string;
  nickname: string | null;
  makeModel: string | null;
  cost: string;
  breakdowns: number;
};

type RatioRow = {
  numerator: number;
  denominator: number;
};

export type KpisResult = {
  lessonsCount: number;
  instructorHours: Array<{
    instructorId: string;
    name: string;
    hours: number;
  }>;
  incomeByCourse: Array<{
    courseName: string;
    amount: string;
  }>;
  totalIncome: string;
  duesTotal: string;
  topDebtors: Array<{
    learnerId: string;
    name: string;
    balance: string;
  }>;
  costPerVehicle: Array<{
    vehicleId: string;
    registration: string;
    vehicleName: string;
    makeModel: string | null;
    cost: string;
    breakdowns: number;
  }>;
  firstTryPassRate: number | null;
  enquiryConversion: number | null;
};

type AlertType = "BREAKDOWN" | "LLR_EXPIRING" | "INSURANCE_DUE" | "SERVICE_DUE";

export type AlertItem = {
  type: AlertType;
  message: string;
  refId: string;
  vehicleName?: string;
  makeModel?: string | null;
  vehicleRegistration?: string;
};

function resolveIstRangeBounds(range: KpiRange): { start: Date; end: Date } {
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const year = nowIst.getUTCFullYear();
  const month = nowIst.getUTCMonth();
  const date = nowIst.getUTCDate();

  if (range === "today") {
    const start = new Date(Date.UTC(year, month, date) - IST_OFFSET_MS);
    const end = new Date(start.getTime() + DAY_MS);
    return { start, end };
  }

  if (range === "week") {
    const dayOfWeek = nowIst.getUTCDay();
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const start = new Date(Date.UTC(year, month, date - diffToMonday) - IST_OFFSET_MS);
    const end = new Date(start.getTime() + 7 * DAY_MS);
    return { start, end };
  }

  const start = new Date(Date.UTC(year, month, 1) - IST_OFFSET_MS);
  const end = new Date(Date.UTC(year, month + 1, 1) - IST_OFFSET_MS);
  return { start, end };
}

function addSixMonths(date: Date): Date {
  const copy = new Date(date.getTime());
  copy.setUTCMonth(copy.getUTCMonth() + 6);
  return copy;
}

function formatIstDate(date: Date): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const day = String(ist.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function computeRatio(row: RatioRow | undefined): number | null {
  if (!row || row.denominator === 0) {
    return null;
  }
  return Math.round((row.numerator / row.denominator) * 10000) / 10000;
}

function escapeCsvCell(value: string | number | null): string {
  const raw = value === null ? "" : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export async function getKpis(range: KpiRange): Promise<KpisResult> {
  const { start, end } = resolveIstRangeBounds(range);

  const [instructorRows, incomeRows, debtorRows, vehicleCostRows, passRateRows, enquiryRows] =
    await Promise.all([
      prisma.$queryRaw<InstructorKpiRow[]>`
      SELECT
        i.id AS "instructorId",
        i.name AS "name",
        COALESCE(SUM(EXTRACT(EPOCH FROM (l.ends_at - l.starts_at)) / 3600.0), 0)::float8 AS "hours",
        COUNT(l.id)::int AS "lessonsCount"
      FROM instructors i
      LEFT JOIN lessons l
        ON l.instructor_id = i.id
        AND l.status = 'COMPLETED'
        AND l.starts_at >= ${start}
        AND l.starts_at < ${end}
      GROUP BY i.id, i.name
      ORDER BY "hours" DESC, i.name ASC
    `,
      prisma.$queryRaw<IncomeByCourseRow[]>`
      SELECT
        c.name AS "courseName",
        COALESCE(SUM(p.amount), 0)::numeric(12,2)::text AS "amount"
      FROM courses c
      LEFT JOIN enrollments e ON e.course_id = c.id
      LEFT JOIN invoices inv ON inv.enrollment_id = e.id
      LEFT JOIN payments p
        ON p.invoice_id = inv.id
        AND p.paid_at >= ${start}
        AND p.paid_at < ${end}
      GROUP BY c.id, c.name
      ORDER BY COALESCE(SUM(p.amount), 0) DESC, c.name ASC
    `,
      prisma.$queryRaw<DebtorRow[]>`
      WITH invoice_balances AS (
        SELECT
          i.id,
          e.learner_id,
          GREATEST(i.grand_total - COALESCE(SUM(p.amount), 0), 0) AS balance
        FROM invoices i
        JOIN enrollments e ON e.id = i.enrollment_id
        LEFT JOIN payments p ON p.invoice_id = i.id
        WHERE i.status IN ('ISSUED', 'PART_PAID')
        GROUP BY i.id, e.learner_id, i.grand_total
      )
      SELECT
        l.id AS "learnerId",
        l.name AS "name",
        SUM(ib.balance)::numeric(12,2)::text AS "balance"
      FROM invoice_balances ib
      JOIN learners l ON l.id = ib.learner_id
      WHERE ib.balance > 0
      GROUP BY l.id, l.name
      ORDER BY SUM(ib.balance) DESC, l.name ASC
    `,
      prisma.$queryRaw<VehicleCostRow[]>`
      SELECT
        v.id AS "vehicleId",
        v.registration AS "registration",
        v.nickname AS "nickname",
        v.make_model AS "makeModel",
        COALESCE(SUM(vc.amount), 0)::numeric(12,2)::text AS "cost",
        v.breakdown_count::int AS "breakdowns"
      FROM vehicles v
      LEFT JOIN vehicle_costs vc
        ON vc.vehicle_id = v.id
        AND vc.occurred_at >= ${start}
        AND vc.occurred_at < ${end}
      GROUP BY v.id, v.registration, v.nickname, v.make_model, v.breakdown_count
      ORDER BY COALESCE(SUM(vc.amount), 0) DESC, v.registration ASC
    `,
      prisma.$queryRaw<RatioRow[]>`
      SELECT
        COUNT(*) FILTER (WHERE result = 'PASSED')::int AS "numerator",
        COUNT(*)::int AS "denominator"
      FROM licence_tests
      WHERE attempt_number = 1
        AND result IS NOT NULL
        AND test_date >= ${start}
        AND test_date < ${end}
    `,
      prisma.$queryRaw<RatioRow[]>`
      SELECT
        COUNT(*) FILTER (WHERE status = 'CONVERTED')::int AS "numerator",
        COUNT(*)::int AS "denominator"
      FROM enquiries
      WHERE created_at >= ${start}
        AND created_at < ${end}
    `,
    ]);

  const lessonsCount = instructorRows.reduce((sum, row) => sum + row.lessonsCount, 0);
  const instructorHours = instructorRows.map((row) => ({
    instructorId: row.instructorId,
    name: row.name,
    hours: Math.round(row.hours * 100) / 100,
  }));

  const incomeByCourse = incomeRows.map((row) => ({
    courseName: row.courseName,
    amount: new Prisma.Decimal(row.amount).toFixed(2),
  }));
  const totalIncome = incomeRows
    .reduce((sum, row) => sum.plus(new Prisma.Decimal(row.amount)), ZERO)
    .toFixed(2);

  const duesTotal = debtorRows
    .reduce((sum, row) => sum.plus(new Prisma.Decimal(row.balance)), ZERO)
    .toFixed(2);
  const topDebtors = debtorRows.slice(0, 5).map((row) => ({
    learnerId: row.learnerId,
    name: row.name,
    balance: new Prisma.Decimal(row.balance).toFixed(2),
  }));

  const costPerVehicle = vehicleCostRows.map((row) => ({
    vehicleId: row.vehicleId,
    registration: row.registration,
    vehicleName: row.nickname ?? row.registration,
    makeModel: row.makeModel,
    cost: new Prisma.Decimal(row.cost).toFixed(2),
    breakdowns: row.breakdowns,
  }));

  return {
    lessonsCount,
    instructorHours,
    incomeByCourse,
    totalIncome,
    duesTotal,
    topDebtors,
    costPerVehicle,
    firstTryPassRate: computeRatio(passRateRows[0]),
    enquiryConversion: computeRatio(enquiryRows[0]),
  };
}

export async function exportKpisCsv(range: KpiRange): Promise<string> {
  const kpis = await getKpis(range);
  const rows: Array<Array<string | number | null>> = [
    ["section", "label", "value", "extra"],
    ["summary", "range", range, ""],
    ["summary", "lessonsCount", kpis.lessonsCount, ""],
    ["summary", "totalIncome", kpis.totalIncome, ""],
    ["summary", "duesTotal", kpis.duesTotal, ""],
    ["summary", "firstTryPassRate", kpis.firstTryPassRate, ""],
    ["summary", "enquiryConversion", kpis.enquiryConversion, ""],
  ];

  for (const inst of kpis.instructorHours) {
    rows.push(["instructorHours", inst.name, inst.hours, inst.instructorId]);
  }
  for (const course of kpis.incomeByCourse) {
    rows.push(["incomeByCourse", course.courseName, course.amount, ""]);
  }
  for (const debtor of kpis.topDebtors) {
    rows.push(["topDebtors", debtor.name, debtor.balance, debtor.learnerId]);
  }
  for (const vehicle of kpis.costPerVehicle) {
    rows.push(["costPerVehicle", vehicle.registration, vehicle.cost, vehicle.breakdowns]);
  }

  return rows.map((row) => row.map(escapeCsvCell).join(",")).join("\n") + "\n";
}

export async function getAlerts(): Promise<{ items: AlertItem[] }> {
  const now = new Date();
  const inSevenDays = new Date(now.getTime() + 7 * DAY_MS);

  const [vehicles, learners] = await Promise.all([
    prisma.vehicle.findMany({
      where: {
        OR: [
          { hasOpenAlert: true },
          { insuranceDueOn: { lte: inSevenDays } },
          { serviceDueOn: { lte: inSevenDays } },
        ],
      },
      select: {
        id: true,
        registration: true,
        nickname: true,
        makeModel: true,
        hasOpenAlert: true,
        insuranceDueOn: true,
        serviceDueOn: true,
      },
      orderBy: { registration: "asc" },
    }),
    prisma.learner.findMany({
      where: { llrIssueDate: { not: null } },
      select: {
        id: true,
        name: true,
        llrIssueDate: true,
      },
      orderBy: { name: "asc" },
    }),
  ]);

  const items: AlertItem[] = [];

  for (const vehicle of vehicles) {
    const vehicleName = vehicle.nickname ?? vehicle.registration;
    if (vehicle.hasOpenAlert) {
      items.push({
        type: "BREAKDOWN",
        message: `Breakdown reported on ${vehicleName}`,
        refId: vehicle.id,
        vehicleName,
        makeModel: vehicle.makeModel,
        vehicleRegistration: vehicle.registration,
      });
    }
    if (vehicle.insuranceDueOn.getTime() <= inSevenDays.getTime()) {
      items.push({
        type: "INSURANCE_DUE",
        message: `Insurance due for ${vehicleName} on ${formatIstDate(vehicle.insuranceDueOn)}`,
        refId: vehicle.id,
        vehicleName,
        makeModel: vehicle.makeModel,
        vehicleRegistration: vehicle.registration,
      });
    }
    if (vehicle.serviceDueOn.getTime() <= inSevenDays.getTime()) {
      items.push({
        type: "SERVICE_DUE",
        message: `Service due for ${vehicleName} on ${formatIstDate(vehicle.serviceDueOn)}`,
        refId: vehicle.id,
        vehicleName,
        makeModel: vehicle.makeModel,
        vehicleRegistration: vehicle.registration,
      });
    }
  }

  for (const learner of learners) {
    if (!learner.llrIssueDate) continue;
    const expiresOn = addSixMonths(learner.llrIssueDate);
    if (expiresOn.getTime() >= now.getTime() && expiresOn.getTime() <= inSevenDays.getTime()) {
      items.push({
        type: "LLR_EXPIRING",
        message: `Learner's licence for ${learner.name} expires on ${formatIstDate(expiresOn)}`,
        refId: learner.id,
      });
    }
  }

  return { items };
}

export async function createReportShareLink(input: CreateReportShareInput) {
  const token = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + SHARE_TTL_MS);

  await prisma.reportShareLink.create({
    data: {
      token,
      range: input.range,
      expiresAt,
    },
  });

  return {
    token,
    url: `/share/report/${token}`,
    range: input.range,
    expiresAt: expiresAt.toISOString(),
  };
}

function parseStoredRange(value: string): KpiRange {
  if (value === "today" || value === "week" || value === "month") {
    return value;
  }
  return "month";
}

export async function getSharedReport(token: string) {
  const link = await prisma.reportShareLink.findUnique({
    where: { token },
    select: { range: true, expiresAt: true },
  });

  if (!link || link.expiresAt.getTime() < Date.now()) {
    throw new AppError("NOT_FOUND", 404, "This report link is invalid or has expired.");
  }

  const range = parseStoredRange(link.range);
  const [school, kpis] = await Promise.all([getPublicSchoolProfile(), getKpis(range)]);

  return {
    schoolName: school.name,
    range,
    generatedAt: new Date().toISOString(),
    expiresAt: link.expiresAt.toISOString(),
    summary: {
      lessonsCount: kpis.lessonsCount,
      totalIncome: kpis.totalIncome,
      duesTotal: kpis.duesTotal,
      firstTryPassRate: kpis.firstTryPassRate,
      enquiryConversion: kpis.enquiryConversion,
      incomeByCourse: kpis.incomeByCourse,
      costPerVehicle: kpis.costPerVehicle,
      instructorHours: kpis.instructorHours,
    },
  };
}

function getIstMonthBounds(monthOffset: 0 | -1): { label: string; start: Date; end: Date } {
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const year = nowIst.getUTCFullYear();
  const month = nowIst.getUTCMonth() + monthOffset;
  const start = new Date(Date.UTC(year, month, 1) - IST_OFFSET_MS);
  const end = new Date(Date.UTC(year, month + 1, 1) - IST_OFFSET_MS);
  const label = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(start);
  return { label, start, end };
}

async function buildMonthPay(monthOffset: 0 | -1) {
  const bounds = getIstMonthBounds(monthOffset);
  const [instructors, lessons] = await Promise.all([
    prisma.instructor.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, hourlyRate: true, status: true },
    }),
    prisma.lesson.findMany({
      where: {
        status: { in: ["COMPLETED", "NO_SHOW"] },
        startsAt: { gte: bounds.start, lt: bounds.end },
      },
      select: {
        instructorId: true,
        startsAt: true,
        endsAt: true,
        status: true,
      },
    }),
  ]);

  const lessonsByInstructor = new Map<string, typeof lessons>();
  for (const lesson of lessons) {
    const list = lessonsByInstructor.get(lesson.instructorId) ?? [];
    list.push(lesson);
    lessonsByInstructor.set(lesson.instructorId, list);
  }

  let totalPay = ZERO;
  let totalHours = 0;

  const items = instructors.map((instructor) => {
    const calc = calculateInstructorPay(
      lessonsByInstructor.get(instructor.id) ?? [],
      instructor.hourlyRate
    );
    totalPay = totalPay.plus(new Prisma.Decimal(calc.pay));
    totalHours += calc.hours;
    return {
      instructorId: instructor.id,
      name: instructor.name,
      status: instructor.status,
      ...calc,
    };
  });

  return {
    label: bounds.label,
    start: bounds.start.toISOString(),
    end: bounds.end.toISOString(),
    items,
    totalHours: Math.round(totalHours * 100) / 100,
    totalPay: totalPay.toFixed(2),
  };
}

export async function getInstructorPayReport() {
  const [thisMonth, lastMonth] = await Promise.all([buildMonthPay(0), buildMonthPay(-1)]);
  return { thisMonth, lastMonth };
}
