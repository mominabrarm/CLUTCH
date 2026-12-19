import { Card } from "@/components/ui/card";

type KpiCardProps = {
  detail: string;
  title: string;
  value: string | number;
};

export function KpiCard({ detail, title, value }: KpiCardProps) {
  return (
    <Card>
      <p className="text-[13px] font-medium leading-4 text-slate-600">{title}</p>
      <p className="mt-2 text-[30px] font-semibold leading-9 tracking-tight text-slate-900 tabular-nums">
        {value}
      </p>
      <p className="mt-1.5 truncate text-xs text-slate-600">{detail}</p>
    </Card>
  );
}
