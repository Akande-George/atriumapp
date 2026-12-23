import type { ReactNode } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

type ReportTableProps = {
  columns: { label: string; isNumber?: boolean }[];
  rows: { key: string; cells: ReactNode[] }[];
  emptyText?: string;
};

/** Rows that are already in order. It prints as it looks. */
export function ReportTable({ columns, rows, emptyText = "Nothing to show for these dates." }: ReportTableProps) {
  if (rows.length === 0) return <p className="text-muted-foreground">{emptyText}</p>;
  const align = (index: number) => cn(columns[index]?.isNumber && "text-right tabular-nums");
  return (
    <div className="rounded-xl border print:rounded-none print:border-0">
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map(({ label }, index) => (
              <TableHead key={label} className={align(index)}>
                {label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ key, cells }) => (
            <TableRow key={key}>
              {cells.map((cell, index) => (
                <TableCell key={index} className={cn(align(index), index === 0 && "min-w-28 whitespace-normal")}>
                  {cell}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
