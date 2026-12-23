"use client";

import Link from "next/link";
import { useState } from "react";
import { ClassTag } from "@/components/atoms/ClassTag";
import { StatusDot } from "@/components/atoms/StatusDot";
import { SearchField } from "@/components/molecules/SearchField";
import { SelectField } from "@/components/molecules/SelectField";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { ClassGroup } from "@/lib/class-groups";
import { phoneMatches } from "@/lib/phone";

type WorkerEntry = {
  id: string;
  fullName: string;
  initials: string;
  photoFileId: string | null;
  roleTitle: string;
  phone: string;
  status: "active" | "inactive";
  classes: { id: string; name: string; group: ClassGroup }[];
  blockIds: string[];
  percentage: number | null;
};
type WorkerListProps = {
  items: WorkerEntry[];
  /** One block or fewer hides the block filter. */
  blocks: { id: string; name: string }[];
};

export function WorkerList({ items, blocks }: WorkerListProps) {
  const [search, setSearch] = useState("");
  const [blockId, setBlockId] = useState("");
  const [status, setStatus] = useState("active");
  const term = search.trim().toLowerCase();
  const shown = items.filter(
    (item) =>
      (!term || item.fullName.toLowerCase().includes(term) || phoneMatches(item.phone, term)) &&
      (!blockId || item.blockIds.includes(blockId)) &&
      (!status || item.status === status),
  );

  return (
    <div className="grid grid-cols-1 gap-4">
      <SearchField label="Search workers" placeholder="Search by name or phone" value={search} onValueChange={setSearch} />
      <div className="grid grid-cols-2 gap-3">
        {blocks.length > 1 ? (
          <SelectField
            label="Block"
            placeholder="All blocks"
            options={blocks.map(({ id, name }) => ({ value: id, label: name }))}
            value={blockId}
            onChange={(event) => setBlockId(event.target.value)}
          />
        ) : null}
        <SelectField
          label="Status"
          placeholder="Any status"
          options={[
            { value: "active", label: "Active" },
            { value: "inactive", label: "Inactive" },
          ]}
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        />
      </div>
      <p role="status" className="text-sm text-muted-foreground tabular-nums">
        {shown.length === 1 ? "1 worker" : `${shown.length} workers`}
      </p>
      {shown.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">No workers match. Change the search or filters.</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {shown.map((item) => (
            <li key={item.id}>
              <Link
                href={`/workers/${item.id}`}
                className="flex min-h-16 items-center gap-3 px-4 py-2 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring"
              >
                <Avatar size="lg">
                  {item.photoFileId ? <AvatarImage src={`/files/${item.photoFileId}`} alt="" /> : null}
                  <AvatarFallback>{item.initials}</AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium break-words">{item.fullName}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                    {item.roleTitle}
                    {item.classes.map((entry) => (
                      <ClassTag key={entry.id} name={entry.name} group={entry.group} />
                    ))}
                    {item.status === "inactive" ? <StatusDot tone="neutral" label="Inactive" className="text-xs" /> : null}
                  </span>
                </span>
                {item.percentage === null ? null : (
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold tabular-nums">{item.percentage}%</span>
                    <span className="block text-xs text-muted-foreground">attendance</span>
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
