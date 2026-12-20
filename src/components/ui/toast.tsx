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
  error: "border-red-300 bg-red-50 text-red-900",
  info: "border-[#8A837C] bg-[#F5F4F0] text-[#4D180A]",
  success: "border-emerald-300 bg-emerald-50 text-emerald-900",
};

export function Toast({ message, onDismiss, title, variant = "info" }: ToastProps) {
  const role = variant === "error" ? "alert" : "status";

  return (
    <div
      aria-live={variant === "error" ? "assertive" : "polite"}
      className={`flex items-start justify-between gap-3 rounded-none border p-4 ${variantClasses[variant]}`}
      role={role}
    >
      <div>
        {title ? <p className="font-semibold">{title}</p> : null}
        <p className="text-sm">{message}</p>
      </div>
      {onDismiss ? (
        <Button aria-label="Dismiss notification" onClick={onDismiss} size="small" variant="ghost">
          <X aria-hidden="true" className="size-4" />
        </Button>
      ) : null}
    </div>
  );
}
