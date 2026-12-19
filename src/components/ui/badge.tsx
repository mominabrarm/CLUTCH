import type { HTMLAttributes } from "react";

export type BadgeVariant =
  "danger" | "info" | "neutral" | "primary" | "success" | "teal" | "violet" | "warning";

type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  variant?: BadgeVariant;
};

const variantClasses: Record<BadgeVariant, string> = {
  danger: "bg-red-100 text-red-800",
  info: "bg-blue-100 text-blue-800",
  neutral: "bg-slate-100 text-slate-700",
  primary: "bg-indigo-100 text-indigo-800",
  success: "bg-green-100 text-green-800",
  teal: "bg-teal-100 text-teal-800",
  violet: "bg-violet-100 text-violet-800",
  warning: "bg-amber-100 text-amber-800",
};

export function Badge({ children, className = "", variant = "neutral", ...props }: BadgeProps) {
  return (
    <span
      {...props}
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold leading-4 ${variantClasses[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
