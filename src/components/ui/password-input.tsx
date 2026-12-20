"use client";

import { useId, useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  error?: string;
  hint?: string;
  label: string;
};

export function PasswordInput({
  "aria-describedby": ariaDescribedby,
  "aria-invalid": ariaInvalid,
  className = "",
  error,
  hint,
  id,
  label,
  ...props
}: PasswordInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [isVisible, setIsVisible] = useState(false);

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
      <div className="relative">
        <input
          {...props}
          aria-describedby={describedBy || undefined}
          aria-invalid={error ? true : ariaInvalid}
          className={`h-10 w-full rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] pl-3 pr-11 text-sm text-[#111827] placeholder:text-[#52525B] transition-colors duration-150 focus-visible:border-[#E45732] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]/20 disabled:bg-[#F8F9FB] disabled:text-[#4B5563] ${error ? "border-red-500" : ""} ${className}`}
          id={inputId}
          type={isVisible ? "text" : "password"}
        />
        <button
          aria-label={isVisible ? "Hide password" : "Show password"}
          aria-pressed={isVisible}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-[#4B5563] transition-colors hover:text-[#111111] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]"
          onClick={() => setIsVisible((current) => !current)}
          type="button"
        >
          {isVisible ? (
            <EyeOff aria-hidden="true" className="size-4" />
          ) : (
            <Eye aria-hidden="true" className="size-4" />
          )}
        </button>
      </div>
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
