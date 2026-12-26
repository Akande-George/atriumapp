"use client";

import { useState } from "react";
import { ChildPicker } from "@/components/molecules/ChildPicker";
import { FormError } from "@/components/molecules/FormError";
import { PickupCode } from "@/components/molecules/PickupCode";
import { PinInput } from "@/components/molecules/PinInput";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { useIdleReset } from "@/hooks/use-countdown";
import { useSavedPhone } from "@/hooks/use-saved-phone";
import type { ServerAction } from "@/lib/action-result";

export type KioskChildOption = { id: string; firstName: string; className: string; state: "ready" | "signed_in" | "collected" };
type FamilyLogin = { serviceId: string; phone: string; pin: string };
export type CheckInActions = {
  findChildren: ServerAction<FamilyLogin, KioskChildOption[]>;
  signIn: ServerAction<FamilyLogin & { childIds: string[] }, { code: string | null }>;
};
type CheckInPanelProps = CheckInActions & {
  serviceId: string;
  onDone: () => void;
  /** True on a parent's phone: it keeps the number for next time and does not clear itself. */
  ownPhone?: boolean;
};

/** On a kiosk, the phone number and PIN live only in this panel, and go when it closes. */
export function CheckInPanel({ serviceId, findChildren, signIn, onDone, ownPhone = false }: CheckInPanelProps) {
  const { phone, setPhone, remember } = useSavedPhone(ownPhone);
  const [pin, setPin] = useState("");
  const [family, setFamily] = useState<KioskChildOption[] | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [signedIn, setSignedIn] = useState<{ code: string | null } | null>(null);
  const lookup = useAction(findChildren, {
    onSuccess: (found) => {
      remember();
      setFamily(found);
      const ready = found.filter((child) => child.state === "ready");
      setChosen(ready.length === 1 ? [ready[0].id] : []);
    },
  });
  const confirm = useAction(signIn, { onSuccess: setSignedIn });
  useIdleReset(ownPhone ? null : 60, onDone, true);

  if (signedIn) return <CodeScreen code={signedIn.code} onDone={onDone} ownPhone={ownPhone} />;
  if (family) {
    const anyoneReady = family.some((child) => child.state === "ready");
    return (
      <div className="page-enter grid gap-6">
        <h1 className="font-display text-5xl leading-none">Hello</h1>
        <ChildPicker items={family.map(({ firstName, ...child }) => ({ ...child, name: firstName }))} chosen={chosen} onChange={setChosen} />
        {anyoneReady ? null : <p className="text-lg">Everyone is signed in already. If you have lost your code, ask the HOD.</p>}
        <FormError message={confirm.error} />
        <Button
          size="kiosk"
          disabled={chosen.length === 0} loading={confirm.pending}
          onClick={() => confirm.run({ serviceId, phone, pin, childIds: chosen })}
        >
          {confirm.pending ? "Signing in" : "Sign in"}
        </Button>
        <Button size="kiosk" variant="outline" onClick={onDone}>
          Cancel
        </Button>
      </div>
    );
  }
  return (
    <form
      className="page-enter grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        lookup.run({ serviceId, phone, pin });
      }}
    >
      <h1 className="font-display text-5xl leading-none">Sign in</h1>
      <TextField
        label="Your phone number"
        type="tel"
        autoComplete={ownPhone ? "tel" : "off"}
        value={phone}
        onChange={(event) => setPhone(event.target.value)}
        className="h-16 text-2xl md:text-2xl"
      />
      <PinInput label="Your family PIN" value={pin} onValueChange={setPin} />
      <FormError message={lookup.error} />
      <Button type="submit" size="kiosk" disabled={phone.trim().length < 5 || pin.length !== 4} loading={lookup.pending}>
        {lookup.pending ? "Checking" : "Continue"}
      </Button>
      <Button size="kiosk" variant="outline" onClick={onDone}>
        Cancel
      </Button>
    </form>
  );
}

function CodeScreen({ code, onDone, ownPhone }: { code: string | null; onDone: () => void; ownPhone: boolean }) {
  useIdleReset(ownPhone ? null : 20, onDone, false);
  return (
    <div className="page-enter grid gap-6">
      {code ? (
        <>
          <PickupCode code={code} />
          <p className="text-center text-xl">Write it down or take a photo. You need it to collect your children.</p>
        </>
      ) : (
        <div role="status" className="grid gap-4 text-center">
          <h1 className="font-display text-5xl leading-none">Signed in</h1>
          <p className="text-xl">Use the pickup code you already have. It covers all your children today.</p>
        </div>
      )}
      <Button size="kiosk" onClick={onDone}>
        Done
      </Button>
      {ownPhone ? null : <p className="text-center text-muted-foreground">This screen closes by itself after 20 seconds.</p>}
    </div>
  );
}
