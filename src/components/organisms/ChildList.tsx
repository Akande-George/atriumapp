"use client";

import {
  createColumnHelper,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon, DownloadIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ClassTag } from "@/components/atoms/ClassTag";
import { StatusDot } from "@/components/atoms/StatusDot";
import { ChildRow } from "@/components/molecules/ChildRow";
import { FormError } from "@/components/molecules/FormError";
import { Pager } from "@/components/molecules/Pager";
import { FilterSelect } from "@/components/molecules/FilterSelect";
import { SearchField } from "@/components/molecules/SearchField";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAction } from "@/hooks/use-action";
import { PAGE_SIZE } from "@/hooks/use-pages";
import type { ServerAction } from "@/lib/action-result";
import { downloadText } from "@/lib/browser-files";
import type { ClassGroup } from "@/lib/class-groups";
import { CHILD_STATUS_LABELS } from "@/lib/labels";
import { phoneMatches } from "@/lib/phone";
import type { ChildStatus } from "@/types";

export type ChildListEntry = {
  id: string;
  name: string;
  initials: string;
  photoFileId: string | null;
  ageYears: number;
  classId: string;
  className: string;
  classGroup: ClassGroup;
  blockId: string | null;
  blockName: string;
  campusName: string;
  status: ChildStatus;
  hasCareAlert: boolean;
  missing: string[];
  guardianName: string;
  guardianPhone: string;
  guardianPhoneText: string;
};
type ChildListProps = {
  items: ChildListEntry[];
  /** Shown only when looking at all campuses. */
  showCampus: boolean;
  /** Left out for people who may not export. */
  exportCsv?: ServerAction<{ childIds: string[] }, string>;
};

const features = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
});
const helper = createColumnHelper<typeof features, ChildListEntry>();
const columns = helper.columns([
  helper.accessor("name", { header: "Name" }),
  helper.accessor("ageYears", { header: "Age" }),
  helper.accessor("className", { header: "Class" }),
  helper.accessor("guardianName", { header: "Parent" }),
  helper.accessor("guardianPhoneText", { header: "Contact" }),
  helper.accessor("status", { header: "Status" }),
]);

const uniqueOptions = (pairs: [string | null, string][]) =>
  [...new Map(pairs.filter(([id]) => id)).entries()].map(([value, label]) => ({ value: value as string, label }));

export function ChildList({ items, showCampus, exportCsv }: ChildListProps) {
  const [search, setSearch] = useState("");
  const [blockId, setBlockId] = useState("");
  const [classId, setClassId] = useState("");
  const [status, setStatus] = useState<string>("active");
  const [incompleteOnly, setIncompleteOnly] = useState(false);
  const download = useAction(exportCsv ?? (async () => ({ ok: false as const, message: "" })), {
    onSuccess: (csv: string) => downloadText(csv, "children.csv"),
  });

  const blocks = uniqueOptions(items.map((item) => [item.blockId, item.blockName]));
  const classes = uniqueOptions(items.map((item) => [item.classId, item.className])).sort((a, b) => a.label.localeCompare(b.label));
  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter(
      (item) =>
        (!term || `${item.name}\n${item.guardianName}`.toLowerCase().includes(term) || phoneMatches(item.guardianPhone, term)) &&
        (!blockId || item.blockId === blockId) &&
        (!classId || item.classId === classId) &&
        (!status || item.status === status) &&
        (!incompleteOnly || item.missing.length > 0),
    );
  }, [items, search, blockId, classId, status, incompleteOnly]);
  const table = useTable({
    features,
    columns,
    data: shown,
    getRowId: (item) => item.id,
    initialState: { sorting: [{ id: "name", desc: false }], pagination: { pageIndex: 0, pageSize: PAGE_SIZE } },
  });
  const rows = table.getRowModel().rows.map((row) => row.original);

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap gap-3">
        <SearchField label="Search children" placeholder="Search by child, parent or phone" value={search} onValueChange={setSearch} />
        {!showCampus && blocks.length > 1 ? (
          <FilterSelect label="Block" placeholder="All blocks" options={blocks} value={blockId} onChange={(event) => setBlockId(event.target.value)} />
        ) : null}
        <FilterSelect label="Class" placeholder="All classes" options={classes} value={classId} onChange={(event) => setClassId(event.target.value)} />
        <FilterSelect
          label="Status"
          placeholder="Any status"
          options={Object.entries(CHILD_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-5 accent-primary"
            checked={incompleteOnly}
            onChange={(event) => setIncompleteOnly(event.target.checked)}
          />
          Only incomplete profiles
        </label>
        <div className="flex items-center gap-4">
          <p role="status" className="text-sm text-muted-foreground tabular-nums">
            {shown.length === 1 ? "1 child" : `${shown.length} children`}
          </p>
          {exportCsv ? (
            <Button
              variant="outline"
              disabled={shown.length === 0} loading={download.pending}
              onClick={() => download.run({ childIds: shown.map((item) => item.id) })}
            >
              <DownloadIcon aria-hidden />
              Export CSV
            </Button>
          ) : null}
        </div>
      </div>
      <FormError message={download.error} />

      {rows.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">No children match. Change the search or filters.</p>
      ) : (
        <>
          <ul className="divide-y rounded-xl border px-4 lg:hidden">
            {rows.map((item) => (
              <li key={item.id}>
                <Link href={`/children/${item.id}`} className="block rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring">
                  <ChildRow
                    name={item.name}
                    initials={item.initials}
                    photoUrl={item.photoFileId ? `/files/${item.photoFileId}` : undefined}
                    ageYears={item.ageYears}
                    className={item.className}
                    classGroup={item.classGroup}
                    hasCareAlert={item.hasCareAlert}
                    note={
                      <>
                        {showCampus ? <span className="text-xs">{item.campusName}</span> : null}
                        {item.missing.length > 0 ? <StatusDot tone="warning" label="Incomplete" className="text-xs" /> : null}
                      </>
                    }
                  />
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden rounded-xl border lg:block">
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((group) => (
                  <TableRow key={group.id}>
                    {group.headers.map((header) => {
                      const direction = header.column.getIsSorted();
                      const Icon = direction === "asc" ? ArrowUpIcon : direction === "desc" ? ArrowDownIcon : ArrowUpDownIcon;
                      return (
                        <TableHead key={header.id} aria-sort={direction ? (direction === "asc" ? "ascending" : "descending") : undefined}>
                          <Button variant="ghost" className="-ml-3 px-3" onClick={header.column.getToggleSortingHandler()}>
                            {String(header.column.columnDef.header)}
                            <Icon aria-hidden className="text-muted-foreground" />
                          </Button>
                        </TableHead>
                      );
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {rows.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="py-0">
                      <Link
                        href={`/children/${item.id}`}
                        className="flex min-h-12 items-center gap-2 font-semibold underline-offset-4 hover:underline"
                      >
                        {item.name}
                        {item.hasCareAlert ? (
                          <span className="text-destructive">
                            <TriangleAlertIcon aria-hidden className="size-4" />
                            <span className="sr-only">Has allergies or care notes</span>
                          </span>
                        ) : null}
                      </Link>
                    </TableCell>
                    <TableCell className="tabular-nums">{item.ageYears}</TableCell>
                    <TableCell>
                      <ClassTag name={item.className} group={item.classGroup} />
                      {showCampus ? <span className="ml-2 text-muted-foreground">{item.campusName}</span> : null}
                    </TableCell>
                    <TableCell>{item.guardianName}</TableCell>
                    <TableCell className="py-0">
                      {item.guardianPhone ? (
                        <a
                          href={`tel:${item.guardianPhone}`}
                          className="inline-flex min-h-11 items-center rounded-lg tabular-nums underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring"
                        >
                          <span className="sr-only">Call {item.guardianName} on </span>
                          {item.guardianPhoneText}
                        </a>
                      ) : (
                        <span className="text-muted-foreground">Not given</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {item.status === "active" && item.missing.length > 0 ? (
                        <StatusDot tone="warning" label="Incomplete" />
                      ) : (
                        <StatusDot tone={item.status === "active" ? "success" : "neutral"} label={CHILD_STATUS_LABELS[item.status]} />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
      <Pager page={table.state.pagination.pageIndex + 1} pageCount={table.getPageCount()} onPageChange={(page) => table.setPageIndex(page - 1)} />
    </div>
  );
}
