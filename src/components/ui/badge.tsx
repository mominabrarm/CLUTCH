import type { HTMLAttributes } from "react";

export type BadgeVariant =
  | "danger"
  | "info"
  | "neutral"
  | "primary"
  | "success"
  | "teal"
  | "violet"
  | "warning";

type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  variant?: BadgeVariant;
};

const variantClasses: Record<BadgeVariant, string> = {
  danger: "border-red-200 bg-red-50 text-red-800",
  info: "border-[#E5E7EB] bg-[#F8F9FB] text-[#111827]",
  neutral: "border-[#E5E7EB] bg-[#F8F9FB] text-[#374151]",
  primary: "border-[#F6CFC3] bg-[#FDF2EE] text-[#CC4927]",
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  teal: "border-emerald-200 bg-emerald-50 text-emerald-800",
  violet: "border-[#E5E7EB] bg-[#F8F9FB] text-[#111827]",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
};

export function Badge({ children, className = "", variant = "neutral", ...props }: BadgeProps) {
  return (
    <span
      {...props}
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold uppercase leading-4 tracking-wide tabular-nums ${variantClasses[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

export function CountdownBadge({ date }: { date: string | Date | null | undefined }) {
  if (!date) return null;
  const targetMs = new Date(date).getTime();
  if (!Number.isFinite(targetMs)) return null;
  const daysLeft = Math.ceil((targetMs - Date.now()) / 86_400_000);

  if (daysLeft < 0) {
    return (
      <span className="inline-flex items-center rounded-full border border-[#F6CFC3] bg-[#FDF2EE] px-2.5 py-1 text-xs font-semibold uppercase leading-4 tabular-nums text-[#CC4927]">
        {Math.abs(daysLeft)}d overdue
      </span>
    );
  }
  if (daysLeft < 10) {
    return (
      <span className="inline-flex items-center rounded-full border border-[#F6CFC3] bg-[#FDF2EE] px-2.5 py-1 text-xs font-semibold uppercase leading-4 tabular-nums text-[#CC4927]">
        {daysLeft}d left
      </span>
    );
  }
  if (daysLeft < 30) {
    return (
      <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold uppercase leading-4 tabular-nums text-amber-900">
        {daysLeft}d left
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-[#E5E7EB] bg-[#F8F9FB] px-2.5 py-1 text-xs font-semibold uppercase leading-4 tabular-nums text-[#374151]">
      {daysLeft}d left
    </span>
  );
}
