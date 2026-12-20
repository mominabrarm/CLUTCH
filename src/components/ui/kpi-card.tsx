import type { ReactNode } from "react";

type KpiCardProps = {
  code?: string;
  detail: string;
  emptyText?: string;
  footerSlot?: ReactNode;
  icon?: ReactNode;
  index?: number;
  rightSlot?: ReactNode;
  tag?: string;
  title: string;
  value?: string | number | null;
};

export function KpiCard({
  code,
  detail,
  emptyText,
  footerSlot,
  icon,
  rightSlot,
  tag,
  title,
  value,
}: KpiCardProps) {
  const showEmpty = Boolean(emptyText) || value === null || value === undefined;

  return (
    <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 transition-colors duration-150 hover:border-[#D1D5DB]">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#374151]">
          {icon ? <span className="text-[#374151]">{icon}</span> : null}
          <span>{title}</span>
          {code ? <span className="sr-only">{code}</span> : null}
        </span>
        {tag ? (
          <span className="rounded-full bg-[#F8F9FB] px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-[#374151]">
            {tag}
          </span>
        ) : null}
      </div>
      <div className="my-3.5 flex items-center justify-between gap-3">
        {showEmpty ? (
          <p className="text-sm font-medium leading-5 text-[#4B5563]">
            {emptyText ?? "No data in this period"}
          </p>
        ) : (
          <p className="text-3xl font-bold leading-9 tracking-tight text-[#111111] tabular-nums md:text-[32px]">
            {value}
          </p>
        )}
        {rightSlot ? <div className="shrink-0">{rightSlot}</div> : null}
      </div>
      {footerSlot ? <div className="mb-3">{footerSlot}</div> : null}
      <p className="truncate text-[13px] font-medium text-[#4B5563] tabular-nums">{detail}</p>
    </div>
  );
}
