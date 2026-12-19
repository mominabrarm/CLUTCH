import type { ReactNode } from "react";
import { AlertCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type ErrorBannerProps = {
  message: ReactNode;
  onDismiss?: () => void;
  title?: string;
};

export function ErrorBanner({ message, onDismiss, title }: ErrorBannerProps) {
  return (
    <div
      className="flex items-start gap-3 rounded-lg border border-red-200 border-l-4 border-l-red-600 bg-red-50 p-4 text-red-800"
      role="alert"
    >
      <AlertCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-red-600" />
      <div className="min-w-0 flex-1">
        {title ? <p className="text-sm font-semibold text-red-900">{title}</p> : null}
        <div className="text-sm leading-6 text-red-800">{message}</div>
      </div>
      {onDismiss ? (
        <Button aria-label="Dismiss error" onClick={onDismiss} variant="ghost">
          <X aria-hidden="true" className="size-4" />
        </Button>
      ) : null}
    </div>
  );
}
