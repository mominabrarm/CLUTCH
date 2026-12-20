import type { HTMLAttributes } from "react";

type CardProps = HTMLAttributes<HTMLDivElement>;

export function Card({ className = "", ...props }: CardProps) {
  return (
    <div
      {...props}
      className={`rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 transition-colors duration-150 hover:border-[#D1D5DB] ${className}`}
    />
  );
}
