import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { formatEnumLabel } from "@/lib/format";

export type Status =
  | "ACTIVE"
  | "AVAILABLE"
  | "BREAKDOWN"
  | "CANCELLED_FREE"
  | "CANCELLED_LATE"
  | "COMPLETED"
  | "COURSE_DONE"
  | "FAILED"
  | "IN_SERVICE"
  | "ISSUED"
  | "DRAFT"
  | "LOST"
  | "NEW"
  | "NO_SHOW"
  | "ON_LEAVE"
  | "PART_PAID"
  | "PASSED"
  | "PAID"
  | "PROSPECT"
  | "SCHEDULED"
  | "TEST_BOOKED"
  | "TRIAL_BOOKED"
  | "CONVERTED";

const statusVariants: Record<Status, BadgeVariant> = {
  ACTIVE: "success",
  AVAILABLE: "success",
  BREAKDOWN: "danger",
  CANCELLED_FREE: "neutral",
  CANCELLED_LATE: "warning",
  COMPLETED: "success",
  COURSE_DONE: "teal",
  CONVERTED: "success",
  DRAFT: "neutral",
  FAILED: "danger",
  IN_SERVICE: "warning",
  ISSUED: "info",
  LOST: "neutral",
  NEW: "info",
  NO_SHOW: "danger",
  ON_LEAVE: "warning",
  PART_PAID: "warning",
  PAID: "success",
  PASSED: "success",
  PROSPECT: "violet",
  SCHEDULED: "info",
  TEST_BOOKED: "primary",
  TRIAL_BOOKED: "primary",
};

type StatusBadgeProps = {
  className?: string;
  status: Status;
};

export function StatusBadge({ className, status }: StatusBadgeProps) {
  const label = formatEnumLabel(status);

  return (
    <Badge className={className} variant={statusVariants[status]}>
      {label}
    </Badge>
  );
}
