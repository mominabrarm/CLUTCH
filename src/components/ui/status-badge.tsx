import { Badge, type BadgeVariant } from "@/components/ui/badge";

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
  | "NO_SHOW"
  | "ON_LEAVE"
  | "PASSED"
  | "PROSPECT"
  | "SCHEDULED"
  | "TEST_BOOKED";

const statusVariants: Record<Status, BadgeVariant> = {
  ACTIVE: "success",
  AVAILABLE: "success",
  BREAKDOWN: "danger",
  CANCELLED_FREE: "neutral",
  CANCELLED_LATE: "warning",
  COMPLETED: "success",
  COURSE_DONE: "teal",
  FAILED: "danger",
  IN_SERVICE: "warning",
  NO_SHOW: "danger",
  ON_LEAVE: "warning",
  PASSED: "success",
  PROSPECT: "violet",
  SCHEDULED: "info",
  TEST_BOOKED: "primary",
};

type StatusBadgeProps = {
  className?: string;
  status: Status;
};

export function StatusBadge({ className, status }: StatusBadgeProps) {
  const label = status.replaceAll("_", " ");

  return (
    <Badge className={className} variant={statusVariants[status]}>
      {label}
    </Badge>
  );
}
