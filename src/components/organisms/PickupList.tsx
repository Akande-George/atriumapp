"use client";

import { useState } from "react";
import { ClassTag } from "@/components/atoms/ClassTag";
import { StatusDot } from "@/components/atoms/StatusDot";
import { FormDialog } from "@/components/molecules/FormDialog";
import { Pager } from "@/components/molecules/Pager";
import { SearchField } from "@/components/molecules/SearchField";
import { GoneHomeForm, type SignOutGoneHome } from "@/components/organisms/GoneHomeForm";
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
  signOutGoneHome?: SignOutGoneHome;
};

/** The pickup code has not been entered yet. A leader can still sign them out. */
const waitsForFamily = (item: SignedInChild) => item.needsCode && !item.requestedAt;

export function PickupList({ items, countryCode, viewWarning, release, releaseManually, signOutGoneHome }: PickupListProps) {
  const [search, setSearch] = useState("");
  const [releasing, setReleasing] = useState<{ items: SignedInChild[]; how: "collected" | "someoneElse" | "goneHome" } | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const term = search.trim().toLowerCase();
  const found = items.filter((item) => item.name.toLowerCase().includes(term));
  // Families who are here come first in the list, so a new one brings everyone back to the first page.
  const here = items.filter((item) => item.requestedAt).map((item) => item.checkInId);
  const { shown, pager } = usePages(found, `${term} ${here.join()}`);
  // Someone else may have released a chosen child, so only those still in the list count.
  const selected = items.filter((item) => chosen.includes(item.checkInId));
  const canChoose = (item: SignedInChild) => signOutGoneHome !== undefined || !waitsForFamily(item);
  // Everyone the search finds, on every page.
  const choosable = found.filter(canChoose).map((item) => item.checkInId);
  const allChosen = choosable.every((id) => chosen.includes(id));
  const close = () => setReleasing(null);
  const done = () => {
    setChosen([]);
    close();
  };
  const single = releasing?.items.length === 1 ? releasing.items[0] : null;

  return (
    <div className="grid grid-cols-1 gap-4">
      <SearchField label="Search children who are signed in" placeholder="Search by name" value={search} onValueChange={setSearch} />
      {shown.length === 0 ? <p className="py-10 text-center text-muted-foreground">No children match.</p> : null}
      {choosable.length > 1 ? (
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-4 px-4 font-medium">
          <input
            type="checkbox"
            checked={allChosen}
            onChange={() => setChosen((current) => (allChosen ? current.filter((id) => !choosable.includes(id)) : [...new Set([...current, ...choosable])]))}
            className="size-6 accent-primary"
          />
          Select all {choosable.length}
        </label>
      ) : null}
      <ul className="grid grid-cols-1 gap-3">
        {shown.map((item) => {
          const waiting = waitsForFamily(item);
          return (
            <li
              key={item.checkInId}
              className={cn("flex flex-wrap items-center gap-4 rounded-xl border p-4", item.requestedAt && "border-2 border-primary bg-accent")}
            >
              {canChoose(item) ? (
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
              ) : null}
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
                  {item.signedInBy ? <span className="text-muted-foreground">Signed in by {item.signedInBy.fullName}</span> : null}
                  {item.hasWarning ? <StatusDot tone="danger" label="Pickup warning" className="font-medium text-destructive" /> : null}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {waiting ? (
                  <p className="self-center text-sm text-muted-foreground">Waiting for the code</p>
                ) : (
                  <Button
                    variant={item.requestedAt ? "default" : "outline"}
                    onClick={() => setReleasing({ items: [item], how: "collected" })}
                    aria-label={`Record pickup for ${item.name}`}
                  >
                    Record pickup
                  </Button>
                )}
                {releaseManually ? (
                  <Button
                    variant="ghost"
                    onClick={() => setReleasing({ items: [item], how: "someoneElse" })}
                    aria-label={item.needsCode ? `Release ${item.name} without the code` : `Release ${item.name} to someone else`}
                  >
                    {item.needsCode ? "No code" : "Someone else"}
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
          {signOutGoneHome && !selected.some(waitsForFamily) ? (
            <Button variant="outline" onClick={() => setReleasing({ items: selected, how: "goneHome" })}>
              Already gone home
            </Button>
          ) : null}
          <Button onClick={() => setReleasing({ items: selected, how: selected.some(waitsForFamily) ? "goneHome" : "collected" })}>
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
        {releasing?.how === "goneHome" && signOutGoneHome ? (
          <GoneHomeForm items={releasing.items} viewWarning={viewWarning} signOut={signOutGoneHome} onSignedOut={done} />
        ) : null}
        {releasing?.how === "collected" ? (
          <ReleaseForm
            items={releasing.items}
            countryCode={countryCode}
            viewWarning={viewWarning}
            release={release}
            onReleased={done}
          />
        ) : null}
        {single && releasing?.how === "someoneElse" && releaseManually ? (
          <ManualReleaseForm {...single} countryCode={countryCode} childName={single.name} viewWarning={viewWarning} release={releaseManually} onReleased={close} />
        ) : null}
      </FormDialog>
    </div>
  );
}
