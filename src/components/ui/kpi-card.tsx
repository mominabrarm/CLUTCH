import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";

type KpiCardProps = {
  detail?: string;
  icon?: LucideIcon;
  title: string;
  value: string | number;
};

export function KpiCard({ detail, icon: Icon, title, value }: KpiCardProps) {
  return (
    <Card>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-slate-600">{title}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
        </div>
        {Icon ? (
          <span className="rounded-lg bg-indigo-50 p-2 text-primary">
            <Icon aria-hidden="true" className="size-5" />
          </span>
        ) : null}
      </div>
      {detail ? <p className="mt-3 text-sm text-slate-500">{detail}</p> : null}
    </Card>
  );
}
