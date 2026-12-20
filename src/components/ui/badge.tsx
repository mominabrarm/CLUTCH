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
