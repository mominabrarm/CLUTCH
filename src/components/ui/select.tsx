"use client";

import { useId, type ReactNode, type SelectHTMLAttributes } from "react";

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  children: ReactNode;
  error?: string;
  hint?: string;
  label: string;
  placeholder?: string;
};

export function Select({
  "aria-describedby": ariaDescribedby,
  "aria-invalid": ariaInvalid,
  children,
  className = "",
  error,
  hint,
  id,
  label,
  placeholder,
  ...props
}: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const describedBy = [
    ariaDescribedby,
    hint ? `${selectId}-hint` : undefined,
    error ? `${selectId}-error` : undefined,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="space-y-1.5">
      <label
        className="block text-xs font-semibold uppercase tracking-wider text-[#374151]"
        htmlFor={selectId}
      >
        {label}
      </label>
      <select
        {...props}
        aria-describedby={describedBy || undefined}
        aria-invalid={error ? true : ariaInvalid}
        className={`h-10 w-full rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-3 text-sm text-[#111827] transition-colors duration-150 focus-visible:border-[#E45732] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]/20 disabled:bg-[#F8F9FB] disabled:text-[#4B5563] ${error ? "border-red-500" : ""} ${className}`}
        id={selectId}
      >
        {placeholder ? (
          <option disabled value="">
            {placeholder}
          </option>
        ) : null}
        {children}
      </select>
      {hint ? (
        <p className="text-[13px] text-[#4B5563]" id={`${selectId}-hint`}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="text-xs font-medium text-red-700" id={`${selectId}-error`} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
