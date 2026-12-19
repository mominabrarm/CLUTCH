type SpinnerProps = {
  label?: string;
  size?: "medium" | "small" | "large";
};

const sizeClasses = {
  large: "size-8 border-[3px]",
  medium: "size-6 border-2",
  small: "size-4 border-2",
};

export function Spinner({ label = "Loading", size = "medium" }: SpinnerProps) {
  return (
    <span
      aria-label={label}
      className="inline-flex items-center gap-2 text-sm text-slate-600"
      role="status"
    >
      <span
        aria-hidden="true"
        className={`animate-spin rounded-full border-current border-r-transparent ${sizeClasses[size]}`}
      />
      <span>{label}</span>
    </span>
  );
}
