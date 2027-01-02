"use client";

import { Trash2Icon } from "lucide-react";
import { useState } from "react";
import { StatusDot } from "@/components/atoms/StatusDot";
import { FilterSelect } from "@/components/molecules/FilterSelect";
import { SearchField } from "@/components/molecules/SearchField";
import { RecordTable } from "@/components/organisms/RecordTable";
import { WorkerDelete } from "@/components/organisms/WorkerDelete";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { ServerAction } from "@/lib/action-result";
import { phoneMatches } from "@/lib/phone";

type WorkerEntry = {
  id: string;
  fullName: string;
  initials: string;
  photoFileId: string | null;
  roleTitle: string;
  phone: string;
  status: "active" | "inactive";
  percentage: number | null;
  hasAccount: boolean;
  hasFilledDetails: boolean;
};
type WorkerListProps = {
  items: WorkerEntry[];
  /** Left out for people who may not change workers. */
  deleteWorker?: ServerAction<{ id: string }>;
};

export function WorkerList({ items, deleteWorker }: WorkerListProps) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("active");
  const [details, setDetails] = useState("");
  const [deleting, setDeleting] = useState<WorkerEntry | null>(null);
  const term = search.trim().toLowerCase();
  const shown = items.filter(
    (item) =>
      (!term || item.fullName.toLowerCase().includes(term) || phoneMatches(item.phone, term)) &&
      (!status || item.status === status) &&
      (!details || item.hasFilledDetails === (details === "filled")),
  );

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <SearchField label="Search workers" placeholder="Search by name or phone" value={search} onValueChange={setSearch} />
        <FilterSelect
          label="Status"
          placeholder="Any status"
          options={[
            { value: "active", label: "Active" },
            { value: "inactive", label: "Inactive" },
          ]}
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        />
        <FilterSelect
          label="Own details"
          placeholder="Anyone"
          options={[
            { value: "filled", label: "Filled in from the link" },
            { value: "missing", label: "Not filled in yet" },
          ]}
          value={details}
          onChange={(event) => setDetails(event.target.value)}
        />
        <p role="status" className="ml-auto text-sm text-muted-foreground tabular-nums">
          {shown.length === 1 ? "1 worker" : `${shown.length} workers`}
        </p>
      </div>
      {shown.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">No workers match. Change the search or filters.</p>
      ) : (
        <RecordTable
          resetKey={`${term} ${status} ${details}`}
          titleLabel="Name"
          columns={[{ label: "Role" }, { label: "Attendance", isNumber: true }]}
          rows={shown.map((item) => {
            const attendance = item.percentage === null ? "None yet" : `${item.percentage}%`;
            return {
              key: item.id,
              href: `/workers/${item.id}`,
              title: item.fullName,
              media: (
                <Avatar size="lg">
                  {item.photoFileId ? <AvatarImage src={`/files/${item.photoFileId}`} alt="" /> : null}
                  <AvatarFallback>{item.initials}</AvatarFallback>
                </Avatar>
              ),
              cells: [item.roleTitle, attendance],
              summary: item.percentage === null ? item.roleTitle : `${item.roleTitle}, ${attendance} attendance`,
              status: <StatusDot tone={item.status === "active" ? "success" : "neutral"} label={item.status === "active" ? "Active" : "Inactive"} />,
              action: deleteWorker ? (
                <Button variant="ghost" size="icon" aria-label={`Delete ${item.fullName}`} onClick={() => setDeleting(item)}>
                  <Trash2Icon aria-hidden />
                </Button>
              ) : undefined,
            };
          })}
        />
      )}
      {deleting && deleteWorker ? <WorkerDelete worker={deleting} deleteWorker={deleteWorker} onClose={() => setDeleting(null)} /> : null}
    </div>
  );
}
