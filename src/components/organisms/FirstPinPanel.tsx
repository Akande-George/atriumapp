"use client";

import { useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { PinInput } from "@/components/molecules/PinInput";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { useIdleReset } from "@/hooks/use-countdown";
import { useSavedPhone } from "@/hooks/use-saved-phone";
import type { ServerAction } from "@/lib/action-result";

type FirstPinPanelProps = {
  setFirstPin: ServerAction<{ phone: string; code: string; pin: string }>;
  onDone: () => void;
  /** True on a parent's phone: it keeps the number for next time and does not clear itself. */
  ownPhone?: boolean;
};

/** For a family with no PIN yet. Today's pickup code shows that someone at the desk has met them. */
export function FirstPinPanel({ setFirstPin, onDone, ownPhone = false }: FirstPinPanelProps) {
  const { phone, setPhone, remember } = useSavedPhone(ownPhone);
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [saved, setSaved] = useState(false);
  const { run, pending, error } = useAction(setFirstPin, {
    onSuccess: () => {
      remember();
      setSaved(true);
    },
  });
  const differs = again.length === 4 && again !== pin;
  useIdleReset(ownPhone ? null : saved ? 20 : 60, onDone, !saved);

  if (saved) {
    return (
      <div className="page-enter grid gap-6 text-center">
        <h1 className="font-display text-5xl leading-none">Your PIN is saved</h1>
        <p role="status" className="text-2xl">
          Next time, choose &quot;Sign in&quot; and use your phone number and this PIN.
        </p>
        <p className="text-lg text-muted-foreground">Keep today&apos;s pickup code. You still need it to collect your children.</p>
        <Button size="kiosk" onClick={onDone}>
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
        run({ phone, code, pin });
      }}
    >
      <div>
        <h1 className="font-display text-5xl leading-none">Set your family PIN</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          For parents who do not have a PIN yet. Someone at the desk must sign your children in first and give you a pickup code.
        </p>
      </div>
      <TextField
        label="Your phone number"
        type="tel"
        autoComplete={ownPhone ? "tel" : "off"}
        value={phone}
        onChange={(event) => setPhone(event.target.value)}
        className="h-16 text-2xl md:text-2xl"
      />
      <PinInput label="Today's pickup code" masked={false} value={code} onValueChange={setCode} />
      <PinInput label="Choose a 4-digit PIN" value={pin} onValueChange={setPin} />
      <PinInput label="Type the PIN again" value={again} onValueChange={setAgain} />
      <FormError message={differs ? "The two PINs are not the same." : error} />
      <Button
        type="submit"
        size="kiosk"
        disabled={phone.trim().length < 5 || code.length !== 4 || pin.length !== 4 || again !== pin}
        loading={pending}
      >
        {pending ? "Saving" : "Save PIN"}
      </Button>
      <Button size="kiosk" variant="outline" onClick={onDone}>
        Cancel
      </Button>
    </form>
  );
}
