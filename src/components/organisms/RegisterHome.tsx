"use client";

import { useState } from "react";
import { FamilyRegisterForm, type RegisterFamily } from "@/components/organisms/FamilyRegisterForm";
import { PhoneNumberForm } from "@/components/organisms/PhoneNumberForm";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { useSavedPhone } from "@/hooks/use-saved-phone";
import type { ServerAction } from "@/lib/action-result";

type RegisterHomeProps = {
  /** The date at the campus. */
  today: string;
  /** Gives first letters only, because anyone can type a number here. */
  find: ServerAction<{ phone: string }, { isKnown: boolean; initials: string[] }>;
  register: RegisterFamily<null>;
};
type Step = { name: "phone" | "done" } | { name: "known"; initials: string[] } | { name: "form"; isKnown: boolean };

/** Opened from the registration link, on any day. Signing in still needs the code at the door. */
export function RegisterHome({ today, find, register }: RegisterHomeProps) {
  const { phone, setPhone, remember, forget } = useSavedPhone();
  const [step, setStep] = useState<Step>({ name: "phone" });
  const lookup = useAction(find, {
    onSuccess: ({ isKnown, initials }) => setStep(isKnown ? { name: "known", initials } : { name: "form", isKnown: false }),
  });
  const addChild = () => setStep({ name: "form", isKnown: true });
  const startAgain = () => {
    forget();
    setStep({ name: "phone" });
  };

  if (step.name === "phone") {
    return (
      <PhoneNumberForm
        title="Register your children"
        intro="Start with your phone number. You will use it each time you come."
        phone={phone}
        onPhoneChange={setPhone}
        onSubmit={() => lookup.run({ phone })}
        pending={lookup.pending}
        error={lookup.error}
      />
    );
  }
  if (step.name === "form") {
    return (
      <FamilyRegisterForm
        phone={phone}
        isKnown={step.isKnown}
        isFromLink
        today={today}
        register={register}
        onSaved={() => {
          remember();
          setStep({ name: "done" });
        }}
        onBack={startAgain}
      />
    );
  }
  const count = step.name === "known" ? step.initials.length : 0;
  return (
    <div className="page-enter grid gap-6">
      <h1 className="font-display text-5xl leading-none">{step.name === "done" ? "Registered" : "You are registered already"}</h1>
      <p role="status" className="text-xl">
        {step.name === "done"
          ? "Your children are registered. When you come, scan the code at the door and enter this phone number to sign them in."
          : count === 0
            ? "We know this phone number, but no children are listed with it now."
            : `${count === 1 ? "1 child is" : `${count} children are`} registered with this phone number: ${new Intl.ListFormat("en-GB").format(step.name === "known" ? step.initials : [])}`}
      </p>
      <Button size="kiosk" onClick={addChild}>
        Add another child
      </Button>
      <Button size="kiosk" variant="outline" onClick={startAgain}>
        Use another number
      </Button>
    </div>
  );
}
