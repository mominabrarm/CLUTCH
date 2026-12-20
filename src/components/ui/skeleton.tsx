type SkeletonCardProps = {
  hasBar?: boolean;
  hasRing?: boolean;
};

export function SkeletonCard({ hasBar = false, hasRing = false }: SkeletonCardProps) {
  return (
    <div
      aria-hidden="true"
      className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="editorial-shimmer h-3.5 w-24 rounded-md" />
        <div className="editorial-shimmer h-4 w-12 rounded-full" />
      </div>
      <div className="mt-3.5 flex items-center justify-between gap-3">
        <div className="editorial-shimmer h-7 w-28 rounded-md" />
        {hasRing ? <div className="editorial-shimmer size-[52px] shrink-0 rounded-full" /> : null}
      </div>
      {hasBar ? <div className="editorial-shimmer mt-3 h-2 w-full rounded-full" /> : null}
      <div className="editorial-shimmer mt-3 h-3 w-36 rounded-md" />
    </div>
  );
}

type SkeletonTableProps = {
  columns?: number;
  hasHeaderBar?: boolean;
  rows?: number;
};

export function SkeletonTable({
  columns = 5,
  hasHeaderBar = false,
  rows = 5,
}: SkeletonTableProps) {
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF]"
    >
      {hasHeaderBar ? (
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
          <div className="space-y-1.5">
            <div className="editorial-shimmer h-4 w-32 rounded-md" />
            <div className="editorial-shimmer h-3 w-20 rounded-md" />
          </div>
          <div className="editorial-shimmer h-9 w-48 rounded-xl" />
        </div>
      ) : null}
      <div className="border-b border-[#E5E7EB] bg-[#F8F9FB] px-4 py-3">
        <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {Array.from({ length: columns }, (_, index) => (
            <div className="editorial-shimmer h-3 rounded" key={index} />
          ))}
        </div>
      </div>
      <div className="divide-y divide-[#E5E7EB]">
        {Array.from({ length: rows }, (_, rowIndex) => (
          <div
            className="grid items-center gap-4 px-4 py-3.5"
            key={rowIndex}
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }, (_, colIndex) => (
              <div
                className={`editorial-shimmer h-3.5 rounded ${colIndex === 0 ? "w-4/5" : "w-3/5"}`}
                key={colIndex}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

type SkeletonListProps = {
  hasHeader?: boolean;
  rows?: number;
};

export function SkeletonList({ hasHeader = true, rows = 4 }: SkeletonListProps) {
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF]"
    >
      {hasHeader ? (
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5">
          <div className="editorial-shimmer h-4 w-36 rounded-md" />
          <div className="editorial-shimmer h-4 w-12 rounded-full" />
        </div>
      ) : null}
      <div className="divide-y divide-[#E5E7EB]">
        {Array.from({ length: rows }, (_, rowIndex) => (
          <div className="flex items-center justify-between gap-4 px-5 py-3.5" key={rowIndex}>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="editorial-shimmer h-3.5 w-48 rounded-md" />
              <div className="editorial-shimmer h-3 w-32 rounded-md" />
            </div>
            <div className="editorial-shimmer h-6 w-20 shrink-0 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
