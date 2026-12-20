import type { ButtonHTMLAttributes } from "react";

type ButtonVariant = "primary" | "secondary" | "danger" | "outline-danger" | "ghost";
type ButtonSize = "small" | "medium" | "large";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  isLoading?: boolean;
  size?: ButtonSize;
  variant?: ButtonVariant;
};

const variantClasses: Record<ButtonVariant, string> = {
  primary: "border-[#E45732] bg-[#E45732] text-white hover:border-[#CC4927] hover:bg-[#CC4927]",
  secondary: "border-[#E5E7EB] bg-[#FFFFFF] text-[#111111] hover:border-[#D1D5DB] hover:bg-[#F8F9FB]",
  danger: "border-[#CC4927] bg-[#CC4927] text-white hover:border-[#B03C1E] hover:bg-[#B03C1E]",
  "outline-danger": "border-[#F6CFC3] bg-[#FFFFFF] text-[#CC4927] hover:bg-[#FDF2EE]",
  ghost: "border-transparent bg-transparent text-[#6B7280] hover:bg-[#F8F9FB] hover:text-[#111111]",
};

const sizeClasses: Record<ButtonSize, string> = {
  small: "min-h-8 px-3 text-[13px]",
  medium: "min-h-9 px-4 text-sm",
  large: "min-h-11 px-5 text-[15px]",
};

export function Button({
  children,
  className = "",
  disabled,
  isLoading = false,
  size = "medium",
  type = "button",
  variant = "primary",
  ...props
}: ButtonProps) {
  const classes = [
    "inline-flex items-center justify-center gap-1.5 rounded-xl border font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732] focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50",
    variantClasses[variant],
    sizeClasses[size],
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      {...props}
      aria-busy={isLoading || undefined}
      className={classes}
      disabled={disabled || isLoading}
      type={type}
    >
      {isLoading ? (
        <span
          aria-hidden="true"
          className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none"
        />
      ) : null}
      {children}
    </button>
  );
}
