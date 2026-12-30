"use client";

import { useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { CollectorFields, collectorsOf, type CollectorChoice, type ReleaseChild } from "@/components/organisms/CollectorFields";
import { SignerFields } from "@/components/organisms/SignerFields";
import type { ViewWarning } from "@/components/organisms/PickupWarning";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

export type ReleaseChildren = ServerAction<{ items: { checkInId: string; collectorId: string | null; identityChecked: boolean }[] }>;
type ReleaseFormProps = {
  /** One child or several, also from different families. */
  items: ReleaseChild[];
  countryCode: string;
  viewWarning: ViewWarning;
  release: ReleaseChildren;
  onReleased: () => void;
};

const NOBODY: CollectorChoice = { collectorId: "", checked: false };
/** Children with a code go to the person who has it. The others go to someone from their family's list. */
const groupOf = (item: ReleaseChild) => item.signedInBy?.codeId ?? item.familyId;

/** Each group needs its own collector, and every warning must be on screen before anyone can be released. */
export function ReleaseForm({ items, countryCode, viewWarning, release, onReleased }: ReleaseFormProps) {
  const [choices, setChoices] = useState<Record<string, CollectorChoice>>({});
  const [warningsShown, setWarningsShown] = useState<string[]>([]);
  const isOne = items.length === 1;
  const success = isOne ? `${items[0].name} has been signed out` : `${items.length} children have been signed out`;
  const { run, pending, error } = useAction(release, { success, onSuccess: onReleased });
  const groups = [...new Set(items.map(groupOf))].map((id) => items.filter((item) => groupOf(item) === id));
  const isChosen = (group: ReleaseChild[]) => {
    const { collectorId, checked } = choices[groupOf(group[0])] ?? NOBODY;
    if (group[0].signedInBy) return checked;
    const person = collectorsOf(group).find((item) => item.id === collectorId);
    return person !== undefined && (!person.isUnchecked || checked);
  };
  const isReady = groups.every(isChosen) && items.every((item) => !item.hasWarning || warningsShown.includes(item.checkInId));

  return (
    <form
      className="grid grid-cols-1 gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        run({
          items: items.map((item) => {
            const { collectorId, checked } = choices[groupOf(item)] ?? NOBODY;
            return { checkInId: item.checkInId, collectorId: item.signedInBy ? null : collectorId, identityChecked: checked };
          }),
        });
      }}
    >
      {groups.map((group) => {
        const id = groupOf(group[0]);
        const choice = choices[id] ?? NOBODY;
        const setChoice = (next: CollectorChoice) => setChoices((current) => ({ ...current, [id]: next }));
        const shared = {
          items: group,
          showNames: !isOne,
          countryCode,
          viewWarning,
          onWarningShown: (checkInId: string) => setWarningsShown((current) => [...current, checkInId]),
        };
        const signer = group[0].signedInBy;
        return signer ? (
          <SignerFields key={id} {...shared} signer={signer} checked={choice.checked} onCheckedChange={(checked) => setChoice({ ...choice, checked })} />
        ) : (
          <CollectorFields key={id} {...shared} choice={choice} onChange={setChoice} />
        );
      })}
      <p className="text-sm text-muted-foreground">
        A code shows that someone has the code, not who they are, so look at the person. If it is not the person named here, do not release the
        child. Ask the HOD.
      </p>
      <FormError message={error} />
      <Button type="submit" size="lg" disabled={!isReady} loading={pending}>
        {pending ? "Waiting for confirmation" : isOne ? "Confirm pickup" : `Sign out ${items.length} children`}
      </Button>
    </form>
  );
}
