"use client";

import { useState } from "react";
import { ClassTag } from "@/components/atoms/ClassTag";
import { StatusDot } from "@/components/atoms/StatusDot";
import { FormDialog } from "@/components/molecules/FormDialog";
import { Pager } from "@/components/molecules/Pager";
import { SearchField } from "@/components/molecules/SearchField";
import { ManualReleaseForm, type ManualRelease } from "@/components/organisms/ManualReleaseForm";
import type { ViewWarning } from "@/components/organisms/PickupWarning";
import { ReleaseForm, type CollectorOption } from "@/components/organisms/ReleaseForm";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { usePages } from "@/hooks/use-pages";
import type { ServerAction } from "@/lib/action-result";
import type { ClassGroup } from "@/lib/class-groups";
import { cn } from "@/lib/utils";

type SignedInChild = {
  checkInId: string;
  name: string;
  initials: string;
  photoFileId: string | null;
  className: string;
  classGroup: ClassGroup;
  signedInAt: string;
  requestedAt: string | null;
  askedByPhone: boolean;
  needsCode: boolean;
  hasWarning: boolean;
  collectors: CollectorOption[];
};
type PickupListProps = {
  items: SignedInChild[];
  countryCode: string;
  viewWarning: ViewWarning;
  release: ServerAction<{ checkInId: string; collectorId: string; identityChecked: boolean }>;
  /** The HOD and admins only. */
  releaseManually?: ServerAction<ManualRelease>;
};

export function PickupList({ items, countryCode, viewWarning, release, releaseManually }: PickupListProps) {
  const [search, setSearch] = useState("");
  const [releasing, setReleasing] = useState<{ child: SignedInChild; manual: boolean } | null>(null);
  const term = search.trim().toLowerCase();
  const found = items.filter((item) => item.name.toLowerCase().includes(term));
  // Families who are here come first in the list, so a new one brings everyone back to the first page.
  const here = items.filter((item) => item.requestedAt).map((item) => item.checkInId);
  const { shown, pager } = usePages(found, `${term} ${here.join()}`);
  const close = () => setReleasing(null);

  return (
    <div className="grid grid-cols-1 gap-4">
      <SearchField label="Search children who are signed in" placeholder="Search by name" value={search} onValueChange={setSearch} />
      {shown.length === 0 ? <p className="py-10 text-center text-muted-foreground">No children match.</p> : null}
      <ul className="grid grid-cols-1 gap-3">
        {shown.map((item) => {
          const waitingForCode = item.needsCode && !item.requestedAt;
          return (
            <li
              key={item.checkInId}
              className={cn("flex flex-wrap items-center gap-4 rounded-xl border p-4", item.requestedAt && "border-2 border-primary bg-accent")}
            >
              <Avatar className="size-14">
                {item.photoFileId ? <AvatarImage src={`/files/${item.photoFileId}`} alt="" /> : null}
                <AvatarFallback>{item.initials}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1 basis-40">
                <p className="font-medium">{item.name}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <ClassTag name={item.className} group={item.classGroup} />
                  {item.requestedAt ? (
                    <StatusDot tone="warning" label={`Family is here, ${item.requestedAt}`} className="font-medium" />
                  ) : (
                    <span className="text-muted-foreground">Signed in at {item.signedInAt}</span>
                  )}
                  {item.requestedAt && item.askedByPhone ? <span>Phone number only, no code</span> : null}
                  {item.hasWarning ? <StatusDot tone="danger" label="Pickup warning" className="font-medium text-destructive" /> : null}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {waitingForCode ? (
                  <p className="self-center text-sm text-muted-foreground">Waiting for the family</p>
                ) : (
                  <Button
                    variant={item.requestedAt ? "default" : "outline"}
                    onClick={() => setReleasing({ child: item, manual: false })}
                    aria-label={`Record pickup for ${item.name}`}
                  >
                    Record pickup
                  </Button>
                )}
                {releaseManually ? (
                  <Button
                    variant="ghost"
                    onClick={() => setReleasing({ child: item, manual: true })}
                    aria-label={`Release ${item.name} without a code`}
                  >
                    {waitingForCode ? "Lost code" : "Someone else"}
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      <Pager {...pager} />
      <FormDialog
        open={releasing !== null}
        onClose={close}
        title={releasing ? `Release ${releasing.child.name}` : ""}
        description="The child is signed out only after you confirm and this window closes."
      >
        {releasing && !releasing.manual ? (
          <ReleaseForm {...releasing.child} childName={releasing.child.name} countryCode={countryCode} viewWarning={viewWarning} release={release} onReleased={close} />
        ) : null}
        {releasing?.manual && releaseManually ? (
          <ManualReleaseForm {...releasing.child} childName={releasing.child.name} viewWarning={viewWarning} release={releaseManually} onReleased={close} />
        ) : null}
      </FormDialog>
    </div>
  );
}
