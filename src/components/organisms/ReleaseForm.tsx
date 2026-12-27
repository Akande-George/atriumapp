"use client";

import { useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { CollectorFields, collectorsOf, type CollectorChoice, type ReleaseChild } from "@/components/organisms/CollectorFields";
import type { ViewWarning } from "@/components/organisms/PickupWarning";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

export type ReleaseChildren = ServerAction<{ items: { checkInId: string; collectorId: string; identityChecked: boolean }[] }>;
type ReleaseFormProps = {
  /** One child or several, also from different families. */
  items: ReleaseChild[];
  countryCode: string;
  viewWarning: ViewWarning;
  release: ReleaseChildren;
  onReleased: () => void;
};

const NOBODY: CollectorChoice = { collectorId: "", checked: false };

/** Each family needs its own collector, and every warning must be on screen before anyone can be released. */
export function ReleaseForm({ items, countryCode, viewWarning, release, onReleased }: ReleaseFormProps) {
  const [choices, setChoices] = useState<Record<string, CollectorChoice>>({});
  const [warningsShown, setWarningsShown] = useState<string[]>([]);
  const isOne = items.length === 1;
  const success = isOne ? `${items[0].name} has been signed out` : `${items.length} children have been signed out`;
  const { run, pending, error } = useAction(release, { success, onSuccess: onReleased });
  const families = [...new Set(items.map((item) => item.familyId))].map((id) => items.filter((item) => item.familyId === id));
  const isChosen = (family: ReleaseChild[]) => {
    const { collectorId, checked } = choices[family[0].familyId] ?? NOBODY;
    const person = collectorsOf(family).find((item) => item.id === collectorId);
    return person !== undefined && (!person.isUnchecked || checked);
  };
  const isReady = families.every(isChosen) && items.every((item) => !item.hasWarning || warningsShown.includes(item.checkInId));

  return (
    <form
      className="grid grid-cols-1 gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        run({
          items: items.map(({ checkInId, familyId }) => {
            const { collectorId, checked } = choices[familyId] ?? NOBODY;
            return { checkInId, collectorId, identityChecked: checked };
          }),
        });
      }}
    >
      {families.map((family) => (
        <CollectorFields
          key={family[0].familyId}
          items={family}
          showNames={!isOne}
          countryCode={countryCode}
          choice={choices[family[0].familyId] ?? NOBODY}
          onChange={(choice) => setChoices((current) => ({ ...current, [family[0].familyId]: choice }))}
          viewWarning={viewWarning}
          onWarningShown={(id) => setWarningsShown((current) => [...current, id])}
        />
      ))}
      <p className="text-sm text-muted-foreground">
        &quot;Family is here&quot; means that someone typed the phone number, so look at the person. If they are not listed, do not release the child.
        Ask the HOD.
      </p>
      <FormError message={error} />
      <Button type="submit" size="lg" disabled={!isReady} loading={pending}>
        {pending ? "Waiting for confirmation" : isOne ? "Confirm pickup" : `Sign out ${items.length} children`}
      </Button>
    </form>
  );
}
