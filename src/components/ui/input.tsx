"use client";

import { useId, type InputHTMLAttributes } from "react";

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  error?: string;
  hint?: string;
  label: string;
};

export function Input({
  "aria-describedby": ariaDescribedby,
  "aria-invalid": ariaInvalid,
  className = "",
  error,
  hint,
  id,
  label,
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const describedBy = [
    ariaDescribedby,
    hint ? `${inputId}-hint` : undefined,
    error ? `${inputId}-error` : undefined,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="space-y-1.5">
      <label
        className="block text-xs font-semibold uppercase tracking-wider text-[#374151]"
        htmlFor={inputId}
      >
        {label}
      </label>
      <input
        {...props}
        aria-describedby={describedBy || undefined}
        aria-invalid={error ? true : ariaInvalid}
        className={`h-10 w-full rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-3 text-sm text-[#111827] placeholder:text-[#52525B] transition-colors duration-150 focus-visible:border-[#E45732] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]/20 disabled:bg-[#F8F9FB] disabled:text-[#4B5563] ${error ? "border-red-500" : ""} ${className}`}
        id={inputId}
      />
      {hint ? (
        <p className="text-[13px] text-[#4B5563]" id={`${inputId}-hint`}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="text-xs font-medium text-red-700" id={`${inputId}-error`} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
