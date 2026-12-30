"use client";

import { useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { SelectField } from "@/components/molecules/SelectField";
import { TextField } from "@/components/molecules/TextField";
import { PickupWarning, type ViewWarning } from "@/components/organisms/PickupWarning";
import { Button } from "@/components/ui/button";
import { formatPhone } from "@/lib/phone";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

export type ManualRelease = {
  checkInId: string;
  collectorId: string | null;
  otherName: string;
  identityChecked: boolean;
  reason: string;
};
type ManualReleaseFormProps = {
  checkInId: string;
  childName: string;
  collectors: { id: string; fullName: string; relationship: string }[];
  hasWarning: boolean;
  signedInBy: { fullName: string; phone: string } | null;
  countryCode: string;
  viewWarning: ViewWarning;
  release: ServerAction<ManualRelease>;
  onReleased: () => void;
};

const OTHER = "other";

/** For someone who is not on the list, or a person who has lost their pickup code. The HOD and admins only. */
export function ManualReleaseForm(props: ManualReleaseFormProps) {
  const { checkInId, childName, collectors, hasWarning, signedInBy, countryCode, viewWarning, release, onReleased } = props;
  const [collector, setCollector] = useState("");
  const [ready, setReady] = useState(!hasWarning);
  const { run, pending, error } = useAction(release, { success: `${childName} has been signed out`, onSuccess: onReleased });
  return (
    <form
      className="grid grid-cols-1 gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        run({
          checkInId,
          collectorId: collector === OTHER ? null : collector,
          otherName: String(form.get("otherName") ?? ""),
          identityChecked: form.get("identityChecked") === "on",
          reason: String(form.get("reason")),
        });
      }}
    >
      {hasWarning ? <PickupWarning checkInId={checkInId} viewWarning={viewWarning} onShown={() => setReady(true)} /> : null}
      {signedInBy ? (
        <p>
          Signed in by {signedInBy.fullName}, {formatPhone(signedInBy.phone, countryCode)}. If someone else is collecting, call the parent on the
          number saved for the family first.
        </p>
      ) : null}
      <SelectField
        label="Who is collecting?"
        placeholder="Choose a person"
        required
        options={[
          ...collectors.map((person) => ({ value: person.id, label: `${person.fullName}, ${person.relationship}` })),
          { value: OTHER, label: "Someone else" },
        ]}
        value={collector}
        onChange={(event) => setCollector(event.target.value)}
      />
      {collector === OTHER ? <TextField label="Their full name" name="otherName" required maxLength={80} autoComplete="off" /> : null}
      <TextField
        label="Reason"
        name="reason"
        description="For example, the parent called. Do not write names here."
        required
        maxLength={200}
        autoComplete="off"
      />
      <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
        <input type="checkbox" name="identityChecked" required className="mt-0.5 size-5 shrink-0 accent-primary" />I have checked who this person is
      </label>
      <FormError message={error} />
      <Button type="submit" size="lg" disabled={!collector || !ready} loading={pending}>
        {pending ? "Waiting for confirmation" : "Release child"}
      </Button>
    </form>
  );
}
