"use client";

import { useState, type ReactNode } from "react";
import { FormError } from "@/components/molecules/FormError";
import { PickupCode } from "@/components/molecules/PickupCode";
import { TextField } from "@/components/molecules/TextField";
import { FamilyRegisterForm, type RegisterFamily } from "@/components/organisms/FamilyRegisterForm";
import { PhoneChildren, type PhoneChildrenActions, type PhoneFamilyView, type SentPerson } from "@/components/organisms/PhoneChildren";
import { PhoneNumberForm } from "@/components/organisms/PhoneNumberForm";
import { PhonePass, type PhonePassView } from "@/components/organisms/PhonePass";
import { PhoneReceive } from "@/components/organisms/PhoneReceive";
import { PhoneSentForm } from "@/components/organisms/PhoneSentForm";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { useSavedPhone } from "@/hooks/use-saved-phone";
import type { ServerAction } from "@/lib/action-result";

type PhoneHomeProps = PhoneChildrenActions & {
  services: { id: string; name: string; startTime: string; canSignIn: boolean }[];
  /** The date at the campus. */
  today: string;
  /** The codes this phone was given, for children who are still here. */
  passes: PhonePassView[];
  receive: ServerAction<{ code: string }, unknown>;
  find: ServerAction<{ phone: string }, PhoneFamilyView>;
  register: RegisterFamily<PhoneFamilyView>;
  /** Announcements to read once the teacher has been told. */
  notices?: ReactNode;
};
type Step =
  | { name: "phone" | "firstTime" | "told" | "code" | "sent" }
  | { name: "signedIn"; code: string }
  | { name: "children"; family: PhoneFamilyView; phone: string; sent: SentPerson | null }
  | { name: "form"; isKnown: boolean };

/** Signing in: phone number, children, pickup code. Collecting: the pickup code. */
export function PhoneHome({ services, today, passes, find, signIn, receive, register, notices }: PhoneHomeProps) {
  const { phone, setPhone, remember, forget } = useSavedPhone();
  const [step, setStep] = useState<Step>({ name: "phone" });
  const canRegister = services.some((service) => service.canSignIn);
  const show = (family: PhoneFamilyView) => {
    remember();
    setStep({ name: "children", family, phone, sent: null });
  };
  const lookup = useAction(find, { onSuccess: (family) => (family.isKnown ? show(family) : setStep({ name: "form", isKnown: false })) });
  const start = () => setStep({ name: "phone" });
  const told = () => setStep({ name: "told" });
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
  if (step.name === "firstTime" && canRegister) {
    return (
      <PhoneNumberForm
        title="Register your children"
        intro="Start with your phone number. You will use it each time you come."
        phone={phone}
        onPhoneChange={setPhone}
        onSubmit={() => lookup.run({ phone })}
        pending={lookup.pending}
        error={lookup.error}
        onBack={start}
      />
    );
  }
  if (step.name === "form" && canRegister) {
    return (
      <FamilyRegisterForm
        phone={phone}
        isKnown={step.isKnown}
        today={today}
        register={register}
        onSaved={show}
        onBack={startAgain}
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
        phone={step.phone}
        sent={step.sent}
        family={step.family}
        services={services}
        signIn={signIn}
        onSignedIn={(code) => setStep({ name: "signedIn", code })}
        onAddChild={canRegister && !step.sent ? () => setStep({ name: "form", isKnown: true }) : undefined}
        onUseAnother={step.sent ? start : startAgain}
      />
    );
  }
  if (step.name === "code") return <PhoneReceive receive={receive} onTold={told} onBack={start} />;
  if (step.name === "sent" && canRegister) {
    return (
      <PhoneSentForm find={find} onFound={(family, parentPhone, sent) => setStep({ name: "children", family, phone: parentPhone, sent })} onBack={start} />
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
            : "Keep this code. You need it to collect the children, and only you can collect them. This phone shows it when you scan the code at the door again."}
        </p>
        {step.name === "signedIn" ? <PickupCode code={step.code} /> : null}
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
        {passes.length > 0 ? (
          <div className="my-8 grid gap-8">
            {passes.map((pass) => (
              <PhonePass key={pass.code} pass={pass} receive={receive} onTold={told} />
            ))}
          </div>
        ) : null}
        <p className="mt-4 text-xl text-muted-foreground">Enter your phone number to sign in your children.</p>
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
            onClick={() => setStep({ name: "firstTime" })}
          >
            First time here? Register your child
          </Button>
        ) : null}
        {canRegister ? (
          <Button
            type="button"
            variant="link"
            className="w-fit px-0 text-lg text-brand-ink underline"
            disabled={lookup.pending}
            onClick={() => setStep({ name: "sent" })}
          >
            Bringing someone else&apos;s children?
          </Button>
        ) : null}
      </div>
      <FormError message={lookup.error} />
      <Button type="submit" size="kiosk" disabled={phone.trim().length < 5} loading={lookup.pending}>
        {lookup.pending ? "Checking" : "Continue"}
      </Button>
      <Button type="button" size="kiosk" variant="outline" onClick={() => setStep({ name: "code" })}>
        I have a pickup code
      </Button>
    </form>
  );
}
