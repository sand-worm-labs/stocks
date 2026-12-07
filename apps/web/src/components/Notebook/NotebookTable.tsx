import type { NotebookOutput } from "@/lib/notebook/view";

type Table = Extract<NotebookOutput, { type: "table" }>;

const formatCell = (value: unknown) =>
  typeof value === "object" && value !== null
    ? JSON.stringify(value)
    : String(value ?? "");

export function NotebookTable({ columns, rows, rowCount }: Table) {
  return (
    <div className="flex flex-col gap-1">
      <div className="max-h-72 overflow-auto">
        <table className="w-full text-left text-[11.5px]">
          <thead className="bg-hover-bg">
            <tr>
              {columns.map(column => (
                <th key={column} className="px-2 py-1 font-semibold">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr
                key={index}
                className="border-border-secondary dark:border-border-tertiary border-t"
              >
                {row.map((value, at) => (
                  <td key={at} className="px-2 py-1 whitespace-nowrap">
                    {formatCell(value)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rowCount > rows.length && (
        <p className="text-ink-400 text-[11px]">
          First {rows.length} of {rowCount.toLocaleString("en-US")} rows
        </p>
      )}
    </div>
  );
}
