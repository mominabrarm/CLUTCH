import type { ReactNode } from "react";

export type TableColumn<Row> = {
  className?: string;
  header: ReactNode;
  key: string;
  render: (row: Row) => ReactNode;
};

type TableProps<Row> = {
  columns: TableColumn<Row>[];
  emptyMessage?: string;
  getRowKey: (row: Row) => string;
  rows: Row[];
};

export function Table<Row>({
  columns,
  emptyMessage = "No records to display.",
  getRowKey,
  rows,
}: TableProps<Row>) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
        <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
          <tr>
            {columns.map((column) => (
              <th className={`px-4 py-3 ${column.className ?? ""}`} key={column.key} scope="col">
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.length ? (
            rows.map((row) => (
              <tr className="text-slate-700" key={getRowKey(row)}>
                {columns.map((column) => (
                  <td className={`px-4 py-3 ${column.className ?? ""}`} key={column.key}>
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td className="px-4 py-8 text-center text-slate-500" colSpan={columns.length}>
                {emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
