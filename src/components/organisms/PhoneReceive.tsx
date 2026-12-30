"use client";

import { useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { isWholeCode, PickupCodeField } from "@/components/molecules/PickupCodeField";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type PhoneReceiveProps = { receive: ServerAction<{ code: string }, unknown>; onTold: () => void; onBack: () => void };

/** For a phone that was not given the code, for example when the desk signed the children in. */
export function PhoneReceive({ receive, onTold, onBack }: PhoneReceiveProps) {
  const [code, setCode] = useState("");
  const { run, pending, error } = useAction(receive, { onSuccess: onTold });
  return (
    <form
      className="page-enter grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        run({ code });
      }}
    >
      <div>
        <h1 className="font-display text-5xl leading-none">Receive children</h1>
        <p className="mt-4 text-xl text-muted-foreground">Enter the code you were given when you signed them in. If you have lost it, ask someone at the desk.</p>
      </div>
      <PickupCodeField value={code} onValueChange={setCode} className="h-16 text-2xl tracking-widest md:text-2xl" />
      <FormError message={error} />
      <Button type="submit" size="kiosk" disabled={!isWholeCode(code)} loading={pending}>
        {pending ? "Telling the teacher" : "Receive children"}
      </Button>
      <Button type="button" size="kiosk" variant="outline" onClick={onBack}>
        Back
      </Button>
    </form>
  );
}
