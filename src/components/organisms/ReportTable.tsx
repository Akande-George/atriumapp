"use client";

import type { ReactNode } from "react";
import { Pager } from "@/components/molecules/Pager";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePages } from "@/hooks/use-pages";
import { cn } from "@/lib/utils";

type ReportTableProps = {
  columns: { label: string; isNumber?: boolean }[];
  rows: { key: string; cells: ReactNode[] }[];
  emptyText?: string;
};

/** Rows that are already in order. The screen shows one page of them, and paper gets them all. */
export function ReportTable({ columns, rows, emptyText = "Nothing to show for these dates." }: ReportTableProps) {
  const { shown, pager } = usePages(rows);
  if (rows.length === 0) return <p className="text-muted-foreground">{emptyText}</p>;
  const align = (index: number) => cn(columns[index]?.isNumber && "text-right tabular-nums");
  return (
    <div className="grid grid-cols-1 gap-4">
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
            {rows.map((row) => (
              <TableRow key={row.key} className={cn(!shown.includes(row) && "hidden print:table-row")}>
                {row.cells.map((cell, index) => (
                  <TableCell key={index} className={cn(align(index), index === 0 && "min-w-28 whitespace-normal")}>
                    {cell}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Pager {...pager} />
    </div>
  );
}
