"use client";

import { useState } from "react";
import { StatusDot } from "@/components/atoms/StatusDot";
import { FormError } from "@/components/molecules/FormError";
import { PickupWarning, type ViewWarning } from "@/components/organisms/PickupWarning";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { formatPhone } from "@/lib/phone";

export type CollectorOption = { id: string; fullName: string; relationship: string; phone: string; photoFileId: string | null; isUnchecked: boolean };
type ReleaseFormProps = {
  checkInId: string;
  childName: string;
  countryCode: string;
  collectors: CollectorOption[];
  hasWarning: boolean;
  viewWarning: ViewWarning;
  release: ServerAction<{ checkInId: string; collectorId: string; identityChecked: boolean }>;
  onReleased: () => void;
};

/** Nobody is chosen at first, and a warning must be on screen before the child can be released. */
export function ReleaseForm({ checkInId, childName, countryCode, collectors, hasWarning, viewWarning, release, onReleased }: ReleaseFormProps) {
  const [collectorId, setCollectorId] = useState("");
  const [checked, setChecked] = useState(false);
  const needsCheck = collectors.some((person) => person.id === collectorId && person.isUnchecked);
  const [ready, setReady] = useState(!hasWarning);
  const { run, pending, error } = useAction(release, { success: `${childName} has been signed out`, onSuccess: onReleased });

  return (
    <form
      className="grid grid-cols-1 gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        run({ checkInId, collectorId, identityChecked: checked });
      }}
    >
      {hasWarning ? <PickupWarning checkInId={checkInId} viewWarning={viewWarning} onShown={() => setReady(true)} /> : null}
      <fieldset>
        <legend className="mb-2 font-medium">Who is collecting?</legend>
        <div className="divide-y rounded-xl border">
          {collectors.map((person) => (
            <label key={person.id} className="flex min-h-16 cursor-pointer items-center gap-3 px-4 py-2 has-checked:bg-accent">
              <input
                type="radio"
                name="collector"
                value={person.id}
                checked={collectorId === person.id}
                onChange={() => {
                  setCollectorId(person.id);
                  setChecked(false);
                }}
                className="size-5 shrink-0 accent-primary"
              />
              <Avatar size="lg">
                {person.photoFileId ? <AvatarImage src={`/files/${person.photoFileId}`} alt="" /> : null}
                <AvatarFallback>{person.fullName[0]}</AvatarFallback>
              </Avatar>
              <span className="min-w-0">
                <span className="block font-medium">{person.fullName}</span>
                <span className="block text-sm text-muted-foreground">
                  {person.relationship}, {formatPhone(person.phone, countryCode)}
                </span>
                {person.isUnchecked ? <StatusDot tone="warning" label="Not checked by a worker yet" className="text-sm" /> : null}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {needsCheck ? (
        <div className="grid gap-2 rounded-xl bg-warning-soft p-4 text-warning">
          <p>
            This child or this person was registered at the kiosk or on a phone, not by a worker. Make sure the child knows them. If the parent
            sent them, call the parent first. If you are not sure, do not release the child. Ask the HOD.
          </p>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
            <input
              type="checkbox"
              checked={checked}
              onChange={(event) => setChecked(event.target.checked)}
              className="size-5 shrink-0 accent-primary"
            />
            I have checked who this person is
          </label>
        </div>
      ) : null}
      <p className="text-sm text-muted-foreground">If the person is not listed, do not release the child. Ask the HOD.</p>
      <FormError message={error} />
      <Button type="submit" size="lg" disabled={!collectorId || !ready || (needsCheck && !checked)} loading={pending}>
        {pending ? "Waiting for confirmation" : "Confirm pickup"}
      </Button>
    </form>
  );
}
