"use client";

import { FormError } from "@/components/molecules/FormError";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";

type PhoneNumberFormProps = {
  title: string;
  intro: string;
  phone: string;
  onPhoneChange: (phone: string) => void;
  onSubmit: () => void;
  pending: boolean;
  error: string | null;
  onBack?: () => void;
};

/** The first question on a public page, because the number may be known already. */
export function PhoneNumberForm({ title, intro, phone, onPhoneChange, onSubmit, pending, error, onBack }: PhoneNumberFormProps) {
  return (
    <form
      className="page-enter grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div>
        <h1 className="font-display text-5xl leading-none">{title}</h1>
        <p className="mt-4 text-xl text-muted-foreground">{intro}</p>
      </div>
      <TextField
        label="Your phone number"
        type="tel"
        autoComplete="tel"
        value={phone}
        onChange={(event) => onPhoneChange(event.target.value)}
        className="h-16 text-2xl md:text-2xl"
      />
      <FormError message={error} />
      <Button type="submit" size="kiosk" disabled={phone.trim().length < 5} loading={pending}>
        {pending ? "Checking" : "Continue"}
      </Button>
      {onBack ? (
        <Button type="button" size="kiosk" variant="outline" onClick={onBack}>
          Back
        </Button>
      ) : null}
    </form>
  );
}
