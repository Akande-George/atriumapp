"use client";

import { useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { TextField } from "@/components/molecules/TextField";
import type { RegisterFamily } from "@/components/organisms/FamilyRegisterForm";
import { Button } from "@/components/ui/button";
import type { FamilyRegistrationValues } from "@/features/kiosk/schemas";
import { useAction } from "@/hooks/use-action";

type JoinFamilyFormProps<Family> = {
  /** As the parent typed them. */
  childNames: string[];
  values: FamilyRegistrationValues;
  register: RegisterFamily<Family>;
  onSaved: (family: Family) => void;
  onBack: () => void;
};

/** The other parent registered these children. This one confirms, and shows they know the family by giving that parent's number. */
export function JoinFamilyForm<Family>({ childNames, values, register, onSaved, onBack }: JoinFamilyFormProps<Family>) {
  const [joinPhone, setJoinPhone] = useState("");
  const { run, pending, error } = useAction(register, { onSuccess: (result) => result.saved && onSaved(result.family) });
  const isOne = childNames.length === 1;
  return (
    <form
      className="page-enter grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        run({ ...values, joinPhone });
      }}
    >
      <div>
        <h1 className="font-display text-5xl leading-none">Already registered</h1>
        <p className="mt-4 text-xl break-words">
          {new Intl.ListFormat("en-GB").format(childNames)} {isOne ? "is" : "are"} registered already. Do you want to add yourself as{" "}
          {isOne ? "a parent or guardian of this child" : "a parent or guardian of these children"}?
        </p>
        <p className="mt-2 text-muted-foreground">You will be added to the whole family, with any brothers and sisters.</p>
        {values.pickups.length > 0 ? (
          <p className="mt-2 text-muted-foreground">The other people you listed will not be added. Ask at the desk to add them.</p>
        ) : null}
      </div>
      <TextField
        label="Phone number of the parent who registered them"
        type="tel"
        autoComplete="off"
        description="We ask for this to keep the children safe."
        value={joinPhone}
        onChange={(event) => setJoinPhone(event.target.value)}
      />
      <FormError message={error} />
      <Button type="submit" size="kiosk" disabled={joinPhone.trim().length < 5} loading={pending}>
        {pending ? "Saving" : "Yes, add me"}
      </Button>
      <Button type="button" size="kiosk" variant="outline" onClick={onBack}>
        Back
      </Button>
    </form>
  );
}
