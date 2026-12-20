import type { ReactNode } from "react";
import { AlertCircle, AlertTriangle, X } from "lucide-react";
import { isBusinessRefusalCode } from "@/lib/format-error";
import { Button } from "@/components/ui/button";

type ErrorBannerProps = {
  code?: string;
  message: ReactNode;
  onDismiss?: () => void;
  title?: string;
  tone?: "error" | "warning";
};

export function ErrorBanner({ code, message, onDismiss, title, tone }: ErrorBannerProps) {
  const isWarning = tone === "warning" || (!tone && isBusinessRefusalCode(code));

  return (
    <div
      className={`flex items-start gap-3 rounded-lg border border-l-4 p-4 ${
        isWarning
          ? "border-amber-200 border-l-amber-500 bg-amber-50 text-amber-900"
          : "border-red-200 border-l-red-600 bg-red-50 text-red-800"
      }`}
      role="alert"
    >
      {isWarning ? (
        <AlertTriangle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-amber-600" />
      ) : (
        <AlertCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-red-600" />
      )}
      <div className="min-w-0 flex-1">
        {title ? (
          <p className={`text-sm font-semibold ${isWarning ? "text-amber-950" : "text-red-900"}`}>
            {title}
          </p>
        ) : null}
        <div className={`text-sm leading-6 ${isWarning ? "text-amber-900" : "text-red-800"}`}>
          {message}
        </div>
      </div>
      {onDismiss ? (
        <Button aria-label="Dismiss notice" onClick={onDismiss} variant="ghost">
          <X aria-hidden="true" className="size-4" />
        </Button>
      ) : null}
    </div>
  );
}
