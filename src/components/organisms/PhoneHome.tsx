"use client";

import { useState, type ReactNode } from "react";
import { FormError } from "@/components/molecules/FormError";
import { TextField } from "@/components/molecules/TextField";
import { FamilyRegisterForm } from "@/components/organisms/FamilyRegisterForm";
import { PhoneChildren, type PhoneChildrenActions, type PhoneFamilyView } from "@/components/organisms/PhoneChildren";
import { Button } from "@/components/ui/button";
import type { FamilyRegistrationValues } from "@/features/kiosk/schemas";
import { useAction } from "@/hooks/use-action";
import { useSavedPhone } from "@/hooks/use-saved-phone";
import type { ServerAction } from "@/lib/action-result";

type PhoneHomeProps = PhoneChildrenActions & {
  services: { id: string; name: string; startTime: string; canSignIn: boolean }[];
  /** The date at the campus. */
  today: string;
  find: ServerAction<{ phone: string }, PhoneFamilyView>;
  register: ServerAction<FamilyRegistrationValues, PhoneFamilyView>;
  /** Announcements to read once the teacher has been told. */
  notices?: ReactNode;
};
type Step = { name: "phone" | "signedIn" | "told" } | { name: "children"; family: PhoneFamilyView } | { name: "form"; isKnown: boolean; isFirstTime?: boolean };

/** Phone number first, then the children, then "Sign in" or "Receive children". */
export function PhoneHome({ services, today, find, signIn, receive, register, notices }: PhoneHomeProps) {
  const { phone, setPhone, remember, forget } = useSavedPhone();
  const [step, setStep] = useState<Step>({ name: "phone" });
  const canRegister = services.some((service) => service.canSignIn);
  const show = (family: PhoneFamilyView) => {
    remember();
    setStep({ name: "children", family });
  };
  const lookup = useAction(find, { onSuccess: (family) => (family.isKnown ? show(family) : setStep({ name: "form", isKnown: false })) });
  const start = () => setStep({ name: "phone" });
  const startAgain = () => {
    forget();
    start();
  };

  if (services.length === 0) {
    return (
      <>
        <h1 className="font-display text-6xl leading-none">Welcome</h1>
        <p className="mt-4 text-xl text-muted-foreground">Sign-in is not open right now. Please speak to someone at the desk.</p>
      </>
    );
  }
  if (step.name === "form" && canRegister) {
    return (
      <FamilyRegisterForm
        phone={phone}
        isKnown={step.isKnown}
        today={today}
        register={register}
        onPhoneChange={step.isFirstTime ? setPhone : undefined}
        onSaved={show}
        onBack={step.isFirstTime ? start : startAgain}
      />
    );
  }
  if (step.name === "form") {
    return (
      <div className="page-enter grid gap-6">
        <h1 className="font-display text-5xl leading-none">We do not know this number</h1>
        <p className="text-xl">Check the number, or ask someone at the desk.</p>
        <Button size="kiosk" onClick={startAgain}>
          Use another number
        </Button>
      </div>
    );
  }
  if (step.name === "children") {
    return (
      <PhoneChildren
        phone={phone}
        family={step.family}
        services={services}
        signIn={signIn}
        receive={receive}
        onSignedIn={() => setStep({ name: "signedIn" })}
        onTold={() => setStep({ name: "told" })}
        onAddChild={canRegister ? () => setStep({ name: "form", isKnown: true }) : undefined}
        onUseAnother={startAgain}
      />
    );
  }
  if (step.name === "signedIn" || step.name === "told") {
    const isTold = step.name === "told";
    return (
      <div className="page-enter grid gap-6 text-center">
        <h1 className="font-display text-5xl leading-none">{isTold ? "We have told the teacher" : "Signed in"}</h1>
        <p role="status" className="text-xl">
          {isTold
            ? "Please go to the classroom. A teacher will check who is collecting before your children leave."
            : "Take your children to their class. When you come back for them, scan the code at the door again."}
        </p>
        {isTold ? notices : null}
        <Button size="kiosk" onClick={start}>
          Done
        </Button>
      </div>
    );
  }
  return (
    <form
      className="page-enter grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        lookup.run({ phone });
      }}
    >
      <div>
        <h1 className="font-display text-6xl leading-none">Welcome</h1>
        <p className="mt-4 text-xl text-muted-foreground">Enter your phone number to sign in or receive your children.</p>
      </div>
      <div className="grid gap-2">
        <TextField
          label="Your phone number"
          type="tel"
          autoComplete="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          className="h-16 text-2xl md:text-2xl"
        />
        {canRegister ? (
          <Button
            type="button"
            variant="link"
            className="w-fit px-0 text-lg text-brand-ink underline"
            disabled={lookup.pending}
            onClick={() => setStep({ name: "form", isKnown: false, isFirstTime: true })}
          >
            First time here? Register your child
          </Button>
        ) : null}
      </div>
      <FormError message={lookup.error} />
      <Button type="submit" size="kiosk" disabled={phone.trim().length < 5} loading={lookup.pending}>
        {lookup.pending ? "Checking" : "Continue"}
      </Button>
    </form>
  );
}
