import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

type ToastVariant = "error" | "info" | "success";

type ToastProps = {
  message: string;
  onDismiss?: () => void;
  title?: string;
  variant?: ToastVariant;
};

const variantClasses: Record<ToastVariant, string> = {
  error: "border-red-200 bg-red-50 text-red-900",
  info: "border-blue-200 bg-blue-50 text-blue-900",
  success: "border-green-200 bg-green-50 text-green-900",
};

export function Toast({ message, onDismiss, title, variant = "info" }: ToastProps) {
  const role = variant === "error" ? "alert" : "status";

  return (
    <div
      aria-live={variant === "error" ? "assertive" : "polite"}
      className={`flex items-start justify-between gap-3 rounded-lg border p-4 ${variantClasses[variant]}`}
      role={role}
    >
      <div>
        {title ? <p className="font-semibold">{title}</p> : null}
        <p className="text-sm">{message}</p>
      </div>
      {onDismiss ? (
        <Button aria-label="Dismiss notification" onClick={onDismiss} variant="ghost">
          <X aria-hidden="true" className="size-5" />
        </Button>
      ) : null}
    </div>
  );
}
