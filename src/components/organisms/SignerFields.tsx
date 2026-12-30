"use client";

import { PickupWarning, type ViewWarning } from "@/components/organisms/PickupWarning";
import type { ReleaseChild } from "@/components/organisms/CollectorFields";
import { formatPhone } from "@/lib/phone";

type SignerFieldsProps = {
  /** Children one person signed in together. */
  items: ReleaseChild[];
  signer: NonNullable<ReleaseChild["signedInBy"]>;
  showNames: boolean;
  countryCode: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  viewWarning: ViewWarning;
  onWarningShown: (checkInId: string) => void;
};

/** The person who signed the children in is the only one who can collect them, so there is nobody to choose. */
export function SignerFields({ items, signer, showNames, countryCode, checked, onCheckedChange, viewWarning, onWarningShown }: SignerFieldsProps) {
  return (
    <fieldset className="grid min-w-0 grid-cols-1 gap-4">
      <legend className="mb-2 font-medium">{showNames ? `Collecting ${items.map((item) => item.name).join(", ")}` : "Who is collecting?"}</legend>
      {items.map((item) =>
        item.hasWarning ? (
          <div key={item.checkInId} className="grid gap-2">
            {showNames ? <p className="font-medium">{item.name}</p> : null}
            <PickupWarning checkInId={item.checkInId} viewWarning={viewWarning} onShown={() => onWarningShown(item.checkInId)} />
          </div>
        ) : null,
      )}
      <div className="rounded-xl border px-4 py-3">
        <p className="text-sm text-muted-foreground">Signed in by</p>
        <p className="text-lg font-medium break-words">{signer.fullName}</p>
        <p className="text-sm text-muted-foreground">
          {signer.relationship}, {formatPhone(signer.phone, countryCode)}
        </p>
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onCheckedChange(event.target.checked)}
          className="size-5 shrink-0 accent-primary"
        />
        I have checked that this is the same person
      </label>
    </fieldset>
  );
}
