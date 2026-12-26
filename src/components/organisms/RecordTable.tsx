"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Pager } from "@/components/molecules/Pager";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePages } from "@/hooks/use-pages";
import { cn } from "@/lib/utils";

export type RecordRow = {
  key: string;
  href: string;
  title: string;
  media?: ReactNode;
  /** One for each column, in order. */
  cells: ReactNode[];
  /** The same facts in one line, for a phone. */
  summary: ReactNode;
  status?: ReactNode;
  /** A PDF that belongs to this row. */
  download?: string;
  /** A button beside the link. */
  action?: ReactNode;
};
type RecordTableProps = {
  /** The heading above the titles. */
  titleLabel: string;
  columns: { label: string; isNumber?: boolean }[];
  rows: RecordRow[];
  /** Changes with the search and filters, to go back to the first page. */
  resetKey?: string;
};

const actionStyle =
  "inline-flex min-h-11 items-center rounded-lg font-semibold text-brand-ink underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring";

/** Records that each open a page: a table on a wide screen, and large rows to tap on a phone. */
export function RecordTable({ titleLabel, columns, rows, resetKey }: RecordTableProps) {
  const { shown, pager } = usePages(rows, resetKey);
  const hasStatus = rows.some((row) => row.status);
  return (
    <div className="grid grid-cols-1 gap-4">
      <ul className="divide-y rounded-xl border lg:hidden">
        {shown.map((row) => (
          <li key={row.key} className="flex items-center">
            <Link
              href={row.href}
              className="flex min-h-16 min-w-0 flex-1 items-center gap-3 px-4 py-3 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring"
            >
              {row.media}
              <span className="min-w-0 flex-1">
                <span className="block font-semibold break-words">{row.title}</span>
                <span className="block text-sm break-words text-muted-foreground">{row.summary}</span>
              </span>
              {row.status}
            </Link>
            {row.action}
          </li>
        ))}
      </ul>
      <div className="hidden rounded-xl border lg:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{titleLabel}</TableHead>
              {columns.map(({ label, isNumber }) => (
                <TableHead key={label} className={cn(isNumber && "text-right")}>
                  {label}
                </TableHead>
              ))}
              {hasStatus ? <TableHead>Status</TableHead> : null}
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((row) => (
              <TableRow key={row.key}>
                <TableCell className="min-w-40 whitespace-normal">
                  <span className="flex items-center gap-3 font-semibold">
                    {row.media}
                    {row.title}
                  </span>
                </TableCell>
                {row.cells.map((cell, index) => (
                  <TableCell key={columns[index].label} className={cn("whitespace-normal", columns[index].isNumber && "text-right tabular-nums")}>
                    {cell}
                  </TableCell>
                ))}
                {hasStatus ? <TableCell>{row.status}</TableCell> : null}
                <TableCell className="py-0 text-right">
                  <span className="inline-flex items-center gap-4">
                    <Link href={row.href} aria-label={`View ${row.title}`} className={actionStyle}>
                      View
                    </Link>
                    {row.download ? (
                      <a href={row.download} aria-label={`Download ${row.title}`} className={actionStyle}>
                        Download
                      </a>
                    ) : null}
                    {row.action}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Pager {...pager} />
    </div>
  );
}
