"use client";

import { useState } from "react";
import { ClassTag } from "@/components/atoms/ClassTag";
import { StatusDot } from "@/components/atoms/StatusDot";
import { FormDialog } from "@/components/molecules/FormDialog";
import { Pager } from "@/components/molecules/Pager";
import { SearchField } from "@/components/molecules/SearchField";
import { ManualReleaseForm, type ManualRelease } from "@/components/organisms/ManualReleaseForm";
import type { ViewWarning } from "@/components/organisms/PickupWarning";
import type { ReleaseChild } from "@/components/organisms/CollectorFields";
import { ReleaseForm, type ReleaseChildren } from "@/components/organisms/ReleaseForm";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { usePages } from "@/hooks/use-pages";
import type { ServerAction } from "@/lib/action-result";
import type { ClassGroup } from "@/lib/class-groups";
import { cn } from "@/lib/utils";

type SignedInChild = ReleaseChild & {
  initials: string;
  photoFileId: string | null;
  className: string;
  classGroup: ClassGroup;
  signedInAt: string;
  requestedAt: string | null;
  needsCode: boolean;
};
type PickupListProps = {
  items: SignedInChild[];
  countryCode: string;
  viewWarning: ViewWarning;
  release: ReleaseChildren;
  /** The HOD and admins only. */
  releaseManually?: ServerAction<ManualRelease>;
};

export function PickupList({ items, countryCode, viewWarning, release, releaseManually }: PickupListProps) {
  const [search, setSearch] = useState("");
  const [releasing, setReleasing] = useState<{ items: SignedInChild[]; manual: boolean } | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const term = search.trim().toLowerCase();
  const found = items.filter((item) => item.name.toLowerCase().includes(term));
  // Families who are here come first in the list, so a new one brings everyone back to the first page.
  const here = items.filter((item) => item.requestedAt).map((item) => item.checkInId);
  const { shown, pager } = usePages(found, `${term} ${here.join()}`);
  // Someone else may have released a chosen child, so only those still in the list count.
  const selected = items.filter((item) => chosen.includes(item.checkInId));
  const close = () => setReleasing(null);
  const single = releasing?.items.length === 1 ? releasing.items[0] : null;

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
              {waitingForCode ? null : (
                <label className="-m-2 grid size-11 shrink-0 cursor-pointer place-items-center">
                  <input
                    type="checkbox"
                    aria-label={`Choose ${item.name}`}
                    checked={chosen.includes(item.checkInId)}
                    onChange={(event) =>
                      setChosen((current) =>
                        event.target.checked ? [...current, item.checkInId] : current.filter((checkInId) => checkInId !== item.checkInId),
                      )
                    }
                    className="size-6 accent-primary"
                  />
                </label>
              )}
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
                  {item.hasWarning ? <StatusDot tone="danger" label="Pickup warning" className="font-medium text-destructive" /> : null}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {waitingForCode ? (
                  <p className="self-center text-sm text-muted-foreground">Waiting for the family</p>
                ) : (
                  <Button
                    variant={item.requestedAt ? "default" : "outline"}
                    onClick={() => setReleasing({ items: [item], manual: false })}
                    aria-label={`Record pickup for ${item.name}`}
                  >
                    Record pickup
                  </Button>
                )}
                {releaseManually ? (
                  <Button
                    variant="ghost"
                    onClick={() => setReleasing({ items: [item], manual: true })}
                    aria-label={`Release ${item.name} to someone else`}
                  >
                    Someone else
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      <Pager {...pager} />
      {selected.length > 0 ? (
        // Above the menu bar on a phone.
        <div className="sticky bottom-20 z-10 flex flex-wrap items-center gap-3 rounded-xl border bg-background p-3 shadow-lg lg:bottom-4">
          <p role="status" className="flex-1 font-medium">
            {selected.length} chosen
          </p>
          <Button variant="ghost" onClick={() => setChosen([])}>
            Clear
          </Button>
          <Button onClick={() => setReleasing({ items: selected, manual: false })}>
            {selected.length === 1 ? "Sign out 1 child" : `Sign out ${selected.length} children`}
          </Button>
        </div>
      ) : null}
      <FormDialog
        open={releasing !== null}
        onClose={close}
        title={single ? `Release ${single.name}` : releasing ? `Release ${releasing.items.length} children` : ""}
        description={`${single ? "The child is" : "The children are"} signed out only after you confirm and this window closes.`}
      >
        {releasing && !releasing.manual ? (
          <ReleaseForm
            items={releasing.items}
            countryCode={countryCode}
            viewWarning={viewWarning}
            release={release}
            onReleased={() => {
              setChosen([]);
              close();
            }}
          />
        ) : null}
        {single && releasing?.manual && releaseManually ? (
          <ManualReleaseForm {...single} childName={single.name} viewWarning={viewWarning} release={releaseManually} onReleased={close} />
        ) : null}
      </FormDialog>
    </div>
  );
}
