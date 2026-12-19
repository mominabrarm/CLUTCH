import { prisma } from "@/lib/db";
import type { KpiRange } from "@/server/analytics/schemas";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

type InstructorKpiRow = {
  instructorId: string;
  name: string;
  hours: number;
  lessonsCount: number;
};

export type KpisResult = {
  lessonsCount: number;
  instructorHours: Array<{
    instructorId: string;
    name: string;
    hours: number;
  }>;
};

export type AlertType = "BREAKDOWN" | "LLR_EXPIRING" | "INSURANCE_DUE" | "SERVICE_DUE";

export type AlertItem = {
  type: AlertType;
  message: string;
  refId: string;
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

export async function getKpis(range: KpiRange): Promise<KpisResult> {
  const { start, end } = resolveIstRangeBounds(range);

  const rows = await prisma.$queryRaw<InstructorKpiRow[]>`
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
  `;

  const lessonsCount = rows.reduce((sum, row) => sum + row.lessonsCount, 0);
  const instructorHours = rows.map((row) => ({
    instructorId: row.instructorId,
    name: row.name,
    hours: Math.round(row.hours * 100) / 100,
  }));

  return { lessonsCount, instructorHours };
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
    if (vehicle.hasOpenAlert) {
      items.push({
        type: "BREAKDOWN",
        message: `Breakdown reported on ${vehicle.registration}`,
        refId: vehicle.id,
      });
    }
    if (vehicle.insuranceDueOn.getTime() <= inSevenDays.getTime()) {
      items.push({
        type: "INSURANCE_DUE",
        message: `Insurance due for ${vehicle.registration} on ${formatIstDate(vehicle.insuranceDueOn)}`,
        refId: vehicle.id,
      });
    }
    if (vehicle.serviceDueOn.getTime() <= inSevenDays.getTime()) {
      items.push({
        type: "SERVICE_DUE",
        message: `Service due for ${vehicle.registration} on ${formatIstDate(vehicle.serviceDueOn)}`,
        refId: vehicle.id,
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
