"use client";

import { useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { TextField } from "@/components/molecules/TextField";
import type { PhoneFamilyView, SentPerson } from "@/components/organisms/PhoneChildren";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type PhoneSentFormProps = {
  find: ServerAction<{ phone: string }, PhoneFamilyView>;
  onFound: (family: PhoneFamilyView, parentPhone: string, sent: SentPerson) => void;
  onBack: () => void;
};

/** For someone the parent sent. The parent's number finds the children, and the code goes to this person. */
export function PhoneSentForm({ find, onFound, onBack }: PhoneSentFormProps) {
  const [parentPhone, setParentPhone] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [isUnknown, setIsUnknown] = useState(false);
  const { run, pending, error } = useAction(find, {
    onSuccess: (family) => (family.isKnown ? onFound(family, parentPhone, { name: name.trim(), phone }) : setIsUnknown(true)),
  });
  return (
    <form
      className="page-enter grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        setIsUnknown(false);
        run({ phone: parentPhone });
      }}
    >
      <div>
        <h1 className="font-display text-5xl leading-none">Bringing someone else&apos;s children</h1>
        <p className="mt-4 text-xl text-muted-foreground">You will get a pickup code. Only you can collect the children with it.</p>
      </div>
      <TextField
        label="The parent's phone number"
        type="tel"
        autoComplete="off"
        value={parentPhone}
        onChange={(event) => setParentPhone(event.target.value)}
      />
      <TextField label="Your full name" autoComplete="name" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
      <TextField label="Your phone number" type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
      <FormError
        message={isUnknown ? "We do not know the parent's number. Check it. If the children are new here, go back and choose \"First time here?\"." : error}
      />
      <Button type="submit" size="kiosk" disabled={parentPhone.trim().length < 5 || phone.trim().length < 5 || !name.trim()} loading={pending}>
        {pending ? "Checking" : "Continue"}
      </Button>
      <Button type="button" size="kiosk" variant="outline" onClick={onBack}>
        Back
      </Button>
    </form>
  );
}
