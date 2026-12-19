import { AlertCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type ErrorBannerProps = {
  message: string;
  onDismiss?: () => void;
  title?: string;
};

export function ErrorBanner({ message, onDismiss, title }: ErrorBannerProps) {
  return (
    <div
      className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-red-900"
      role="alert"
    >
      <AlertCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        <p className="text-sm leading-6">{message}</p>
      </div>
      {onDismiss ? (
        <Button aria-label="Dismiss error" onClick={onDismiss} variant="ghost">
          <X aria-hidden="true" className="size-5" />
        </Button>
      ) : null}
    </div>
  );
}
