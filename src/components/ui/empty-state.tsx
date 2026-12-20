import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

type EmptyStateProps = {
  action?: ReactNode;
  description: string;
  texture?: "crosshair" | "dots" | "ledger" | "none";
  title: string;
  variant?: "card" | "flat";
};

export function EmptyState({
  action,
  description,
  title,
  variant = "card",
}: EmptyStateProps) {
  const content = (
    <>
      <p className="text-base font-semibold text-[#1F2937]">{title}</p>
      <p className="mt-1.5 max-w-md text-sm leading-6 text-[#4B5563]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </>
  );

  if (variant === "flat") {
    return <div className="flex flex-col items-center px-4 py-10 text-center">{content}</div>;
  }

  return <Card className="flex flex-col items-center px-6 py-10 text-center">{content}</Card>;
}
