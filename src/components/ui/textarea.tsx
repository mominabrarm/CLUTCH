"use client";

import { useId, type TextareaHTMLAttributes } from "react";

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  error?: string;
  hint?: string;
  label: string;
};

export function Textarea({
  "aria-describedby": ariaDescribedby,
  "aria-invalid": ariaInvalid,
  className = "",
  error,
  hint,
  id,
  label,
  ...props
}: TextareaProps) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const describedBy = [
    ariaDescribedby,
    hint ? `${textareaId}-hint` : undefined,
    error ? `${textareaId}-error` : undefined,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="space-y-1.5">
      <label
        className="block text-xs font-semibold uppercase tracking-wider text-[#374151]"
        htmlFor={textareaId}
      >
        {label}
      </label>
      <textarea
        {...props}
        aria-describedby={describedBy || undefined}
        aria-invalid={error ? true : ariaInvalid}
        className={`w-full rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2.5 text-sm text-[#111827] placeholder:text-[#52525B] transition-colors duration-150 focus-visible:border-[#E45732] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]/20 disabled:bg-[#F8F9FB] disabled:text-[#4B5563] ${error ? "border-red-500" : ""} ${className}`}
        id={textareaId}
      />
      {hint ? (
        <p className="text-[13px] text-[#4B5563]" id={`${textareaId}-hint`}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="text-xs font-medium text-red-700" id={`${textareaId}-error`} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
