import type { ReactNode } from "react";

export type RowAccent = "danger" | "espresso" | "neutral" | "success" | "warning";

export type TableColumn<Row> = {
  align?: "left" | "right";
  className?: string;
  header: ReactNode;
  key: string;
  render: (row: Row) => ReactNode;
};

type TableProps<Row> = {
  columns: TableColumn<Row>[];
  emptyMessage?: string;
  getRowAccent?: (row: Row) => RowAccent;
  getRowKey: (row: Row) => string;
  rows: Row[];
  variant?: "bordered" | "embedded";
};

const accentBorderClasses: Record<RowAccent, string> = {
  danger: "border-l-2 border-l-[#E45732]",
  espresso: "border-l-2 border-l-[#111111]",
  neutral: "border-l-2 border-l-transparent",
  success: "border-l-2 border-l-emerald-500",
  warning: "border-l-2 border-l-amber-500",
};

export function Table<Row>({
  columns,
  emptyMessage = "No records to display.",
  getRowAccent,
  getRowKey,
  rows,
  variant = "bordered",
}: TableProps<Row>) {
  const wrapperClass =
    variant === "embedded"
      ? "overflow-x-auto bg-[#FFFFFF]"
      : "overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF]";

  return (
    <div className={wrapperClass}>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-[#E5E7EB] text-left text-sm">
          <thead className="sticky top-0 z-10 bg-[#F8F9FB] text-xs font-bold uppercase tracking-wider text-[#374151]">
            <tr>
              {columns.map((column, index) => (
                <th
                  className={`px-4 py-3.5 ${index === 0 ? "border-l-2 border-l-transparent" : ""} ${
                    column.align === "right" ? "text-right" : "text-left"
                  } ${column.className ?? ""}`}
                  key={column.key}
                  scope="col"
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB] bg-[#FFFFFF] text-sm text-[#111827]">
            {rows.length ? (
              rows.map((row) => {
                const accent = getRowAccent ? getRowAccent(row) : "neutral";
                return (
                  <tr
                    className="text-sm text-[#111827] transition-colors duration-150 hover:bg-[#FDF2EE]/60"
                    key={getRowKey(row)}
                  >
                    {columns.map((column, index) => (
                      <td
                        className={`px-4 py-3.5 ${index === 0 ? accentBorderClasses[accent] : ""} ${
                          column.align === "right" ? "text-right tabular-nums" : "text-left"
                        } ${column.className ?? ""}`}
                        key={column.key}
                      >
                        {column.render(row)}
                      </td>
                    ))}
                  </tr>
                );
              })
            ) : (
              <tr>
                <td className="px-4 py-8 text-center text-sm text-[#4B5563]" colSpan={columns.length}>
                  {emptyMessage}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
