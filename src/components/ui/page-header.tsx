import type { ReactNode } from "react";

type PageHeaderProps = {
  action?: ReactNode;
  code?: string;
  description?: string;
  title: string;
};

export function PageHeader({ action, code, description, title }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 border-b border-[#E5E7EB] bg-white/85 px-5 py-5 backdrop-blur-sm sm:flex-row sm:items-end sm:justify-between sm:px-6">
      <div>
        {code ? (
          <p className="mb-1 font-mono text-xs font-semibold uppercase tracking-wider text-[#374151]">
            {code}
          </p>
        ) : null}
        <h1 className="text-2xl font-bold tracking-tight text-[#111111] md:text-3xl">{title}</h1>
        {description ? (
          <p className="mt-1 text-[15px] font-normal text-[#4B5563]">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
