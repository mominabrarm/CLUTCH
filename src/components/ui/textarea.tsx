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
    <div className="space-y-1">
      <label className="block text-sm font-medium text-slate-700" htmlFor={textareaId}>
        {label}
      </label>
      <textarea
        {...props}
        aria-describedby={describedBy || undefined}
        aria-invalid={error ? true : ariaInvalid}
        className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 disabled:bg-slate-100 ${error ? "border-red-500" : ""} ${className}`}
        id={textareaId}
      />
      {hint ? (
        <p className="text-sm text-slate-500" id={`${textareaId}-hint`}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="text-sm text-red-700" id={`${textareaId}-error`} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
