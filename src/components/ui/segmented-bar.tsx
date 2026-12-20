type SegmentedBarProps = {
  className?: string;
  primaryLabel?: string;
  primaryValue: number;
  secondaryLabel?: string;
  secondaryValue: number;
};

export function SegmentedBar({
  className = "",
  primaryLabel,
  primaryValue,
  secondaryLabel,
  secondaryValue,
}: SegmentedBarProps) {
  const safePrimary = Number.isFinite(primaryValue) && primaryValue > 0 ? primaryValue : 0;
  const safeSecondary =
    Number.isFinite(secondaryValue) && secondaryValue > 0 ? secondaryValue : 0;
  const total = safePrimary + safeSecondary;
  const primaryPct = total > 0 ? (safePrimary / total) * 100 : 0;
  const secondaryPct = total > 0 ? (safeSecondary / total) * 100 : 0;

  return (
    <div
      aria-label={
        primaryLabel && secondaryLabel ? `${primaryLabel} vs ${secondaryLabel}` : undefined
      }
      className={`flex h-2 w-full overflow-hidden rounded-full bg-[#E5E7EB] ${className}`}
    >
      {total > 0 ? (
        <>
          <div
            className="h-full bg-[#111111] transition-[width] duration-[600ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ width: `${primaryPct}%` }}
          />
          <div
            className="h-full bg-[#E45732] transition-[width] duration-[600ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ width: `${secondaryPct}%` }}
          />
        </>
      ) : null}
    </div>
  );
}
