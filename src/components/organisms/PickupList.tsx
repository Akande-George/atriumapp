"use client";

import { useState } from "react";
import { ClassTag } from "@/components/atoms/ClassTag";
import { StatusDot } from "@/components/atoms/StatusDot";
import { FormDialog } from "@/components/molecules/FormDialog";
import { SearchField } from "@/components/molecules/SearchField";
import { ReleaseForm, type CollectorOption } from "@/components/organisms/ReleaseForm";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { ServerAction } from "@/lib/action-result";
import type { ClassGroup } from "@/lib/class-groups";

type SignedInChild = {
  checkInId: string;
  name: string;
  initials: string;
  photoFileId: string | null;
  className: string;
  classGroup: ClassGroup;
  signedInAt: string;
  requestedAt: string | null;
  needsCode: boolean;
  hasWarning: boolean;
  collectors: CollectorOption[];
};
type PickupListProps = {
  items: SignedInChild[];
  countryCode: string;
  viewWarning: ServerAction<{ checkInId: string }, string | null>;
  release: ServerAction<{ checkInId: string; collectorId: string }>;
};

export function PickupList({ items, countryCode, viewWarning, release }: PickupListProps) {
  const [search, setSearch] = useState("");
  const [releasing, setReleasing] = useState<SignedInChild | null>(null);
  const term = search.trim().toLowerCase();
  const shown = items.filter((item) => item.name.toLowerCase().includes(term));

  return (
    <div className="grid grid-cols-1 gap-4">
      <SearchField label="Search children who are signed in" placeholder="Search by name" value={search} onValueChange={setSearch} />
      {shown.length === 0 ? <p className="py-10 text-center text-muted-foreground">No children match.</p> : null}
      <ul className="grid grid-cols-1 gap-3">
        {shown.map((item) => {
          const waitingForCode = item.needsCode && !item.requestedAt;
          return (
            <li key={item.checkInId} className="flex flex-wrap items-center gap-4 rounded-xl border p-4">
              <Avatar className="size-14">
                {item.photoFileId ? <AvatarImage src={`/files/${item.photoFileId}`} alt="" /> : null}
                <AvatarFallback>{item.initials}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1 basis-40">
                <p className="font-medium">{item.name}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <ClassTag name={item.className} group={item.classGroup} />
                  <span className="text-muted-foreground">Signed in at {item.signedInAt}</span>
                  {item.requestedAt ? <StatusDot tone="warning" label={`Family is here, ${item.requestedAt}`} /> : null}
                  {item.hasWarning ? <StatusDot tone="danger" label="Pickup warning" className="font-medium text-destructive" /> : null}
                </p>
              </div>
              {waitingForCode ? (
                <p className="text-sm text-muted-foreground">Waiting for the pickup code</p>
              ) : (
                <Button
                  variant={item.requestedAt ? "default" : "outline"}
                  onClick={() => setReleasing(item)}
                  aria-label={`Record pickup for ${item.name}`}
                >
                  Record pickup
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <FormDialog
        open={releasing !== null}
        onClose={() => setReleasing(null)}
        title={releasing ? `Release ${releasing.name}` : ""}
        description="The child is signed out only after you confirm and this window closes."
      >
        {releasing ? (
          <ReleaseForm
            checkInId={releasing.checkInId}
            childName={releasing.name}
            countryCode={countryCode}
            collectors={releasing.collectors}
            hasWarning={releasing.hasWarning}
            viewWarning={viewWarning}
            release={release}
            onReleased={() => setReleasing(null)}
          />
        ) : null}
      </FormDialog>
    </div>
  );
}
