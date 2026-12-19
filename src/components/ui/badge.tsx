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
  info: "border-blue-200 bg-blue-50 text-blue-800",
  neutral: "border-slate-200 bg-slate-100 text-slate-700",
  primary: "border-indigo-200 bg-indigo-50 text-indigo-800",
  success: "border-green-200 bg-green-50 text-green-800",
  teal: "border-teal-200 bg-teal-50 text-teal-800",
  violet: "border-violet-200 bg-violet-50 text-violet-800",
  warning: "border-amber-200 bg-amber-50 text-amber-800",
};

export function Badge({ children, className = "", variant = "neutral", ...props }: BadgeProps) {
  return (
    <span
      {...props}
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold leading-4 ${variantClasses[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
