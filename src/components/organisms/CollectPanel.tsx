"use client";

import { useState, type ReactNode } from "react";
import { FormError } from "@/components/molecules/FormError";
import { PinInput } from "@/components/molecules/PinInput";
import { TextField } from "@/components/molecules/TextField";
import { PickupRegisterForm } from "@/components/organisms/PickupRegisterForm";
import { Button } from "@/components/ui/button";
import type { PickupRegistrationValues } from "@/features/kiosk/schemas";
import { useAction } from "@/hooks/use-action";
import { useIdleReset } from "@/hooks/use-countdown";
import { useSavedPhone } from "@/hooks/use-saved-phone";
import type { ServerAction } from "@/lib/action-result";

export type CollectActions = {
  collectByPhone: ServerAction<{ phone: string }, { status: "asked" | "not_signed_in" | "unknown" }>;
  registerForPickup: ServerAction<PickupRegistrationValues>;
  requestPickup: ServerAction<{ code: string }, { firstNames: string[] }>;
};
type CollectPanelProps = CollectActions & {
  /** Services open today. Children can be registered for these only. */
  services: { id: string; name: string; startTime: string }[];
  today: string;
  onDone: () => void;
  /** Announcements to read once the teacher has been told. */
  notices?: ReactNode;
  ownPhone?: boolean;
};
type Step = { name: "phone" | "code" | "nobody" } | { name: "form"; isKnown: boolean } | { name: "told"; firstNames: string[] };

const names = new Intl.ListFormat("en-GB");
const IDLE_SECONDS = { phone: 60, code: 60, nobody: 60, form: 180, told: 20 };

/** Tells the teacher the family is here. The child is signed out only when the teacher confirms. */
export function CollectPanel(props: CollectPanelProps) {
  const { collectByPhone, registerForPickup, requestPickup, services, today, onDone, notices, ownPhone = false } = props;
  const { phone, setPhone, remember } = useSavedPhone(ownPhone);
  const [code, setCode] = useState("");
  const [step, setStep] = useState<Step>({ name: "phone" });
  const byPhone = useAction(collectByPhone, {
    onSuccess: ({ status }) => {
      if (status !== "unknown") remember();
      if (status === "asked") setStep({ name: "told", firstNames: [] });
      else if (status === "unknown" && services.length > 0) setStep({ name: "form", isKnown: false });
      else setStep({ name: "nobody" });
    },
  });
  const byCode = useAction(requestPickup, { onSuccess: ({ firstNames }) => setStep({ name: "told", firstNames }) });
  const isTold = step.name === "told";
  const hasNotices = Boolean(notices);
  // Longer when there is something to read or fill in, and a touch starts the time again.
  useIdleReset(ownPhone ? null : isTold && hasNotices ? 40 : IDLE_SECONDS[step.name], onDone, !isTold || hasNotices);

  if (step.name === "told") {
    return (
      <div className="page-enter grid gap-6 text-center">
        <h1 className="font-display text-5xl leading-none">We have told the teacher</h1>
        <p role="status" className="text-2xl">
          Please go to the classroom to collect {step.firstNames.length > 0 ? names.format(step.firstNames) : "your children"}.
        </p>
        <p className="text-lg text-muted-foreground">A teacher will check who is collecting before your children leave.</p>
        {notices}
        <Button size="kiosk" className="sticky bottom-4" onClick={onDone}>
          Done
        </Button>
      </div>
    );
  }
  if (step.name === "form") {
    return (
      <PickupRegisterForm
        phone={phone}
        isKnown={step.isKnown}
        services={services}
        today={today}
        register={registerForPickup}
        onSaved={() => {
          remember();
          setStep({ name: "told", firstNames: [] });
        }}
        onBack={() => setStep({ name: "phone" })}
      />
    );
  }
  if (step.name === "nobody") {
    return (
      <div className="page-enter grid gap-6">
        <h1 className="font-display text-5xl leading-none">Nobody is waiting</h1>
        <p role="status" className="text-xl">
          No child is signed in with this phone number now. Please ask the teacher, or someone at the desk.
        </p>
        {services.length > 0 ? (
          <Button size="kiosk" onClick={() => setStep({ name: "form", isKnown: true })}>
            My child is not registered yet
          </Button>
        ) : null}
        <Button size="kiosk" variant="outline" onClick={() => setStep({ name: "phone" })}>
          Use another number
        </Button>
        <Button size="kiosk" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    );
  }
  const isCode = step.name === "code";
  return (
    <form
      key={step.name}
      className="page-enter grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (isCode) byCode.run({ code });
        else byPhone.run({ phone });
      }}
    >
      <h1 className="font-display text-5xl leading-none">Collect children</h1>
      {isCode ? (
        <PinInput label="Your pickup code" masked={false} value={code} onValueChange={setCode} />
      ) : (
        <TextField
          label="Your phone number"
          type="tel"
          autoComplete={ownPhone ? "tel" : "off"}
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          className="h-16 text-2xl md:text-2xl"
        />
      )}
      <FormError message={isCode ? byCode.error : byPhone.error} />
      <Button
        type="submit"
        size="kiosk"
        disabled={isCode ? code.length !== 4 : phone.trim().length < 5}
        loading={byCode.pending || byPhone.pending}
      >
        {byCode.pending || byPhone.pending ? "Checking" : "Continue"}
      </Button>
      <Button type="button" size="kiosk" variant="outline" onClick={onDone}>
        Cancel
      </Button>
      <Button type="button" variant="ghost" size="lg" onClick={() => setStep({ name: isCode ? "phone" : "code" })}>
        {isCode ? "Use my phone number" : "Use a pickup code"}
      </Button>
    </form>
  );
}
