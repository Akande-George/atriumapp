"use client";

import { useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { PinInput } from "@/components/molecules/PinInput";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { useIdleReset } from "@/hooks/use-countdown";
import type { ServerAction } from "@/lib/action-result";

type CollectPanelProps = {
  requestPickup: ServerAction<{ code: string }, { firstNames: string[] }>;
  onDone: () => void;
  ownPhone?: boolean;
};

const names = new Intl.ListFormat("en-GB");

/** Tells the teacher the family is here. The child is signed out only when the teacher confirms. */
export function CollectPanel({ requestPickup, onDone, ownPhone = false }: CollectPanelProps) {
  const [code, setCode] = useState("");
  const [firstNames, setFirstNames] = useState<string[] | null>(null);
  const { run, pending, error } = useAction(requestPickup, { onSuccess: (result) => setFirstNames(result.firstNames) });
  useIdleReset(ownPhone ? null : firstNames ? 20 : 60, onDone, !firstNames);

  if (firstNames) {
    return (
      <div className="page-enter grid gap-6 text-center">
        <h1 className="font-display text-5xl leading-none">We have told the teacher</h1>
        <p role="status" className="text-2xl">
          Please go to the classroom to collect {names.format(firstNames)}.
        </p>
        <p className="text-lg text-muted-foreground">A teacher will check who is collecting before your children leave.</p>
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
        run({ code });
      }}
    >
      <h1 className="font-display text-5xl leading-none">Collect children</h1>
      <PinInput label="Your pickup code" masked={false} value={code} onValueChange={setCode} />
      <FormError message={error} />
      <Button type="submit" size="kiosk" disabled={code.length !== 4} loading={pending}>
        {pending ? "Checking" : "Continue"}
      </Button>
      <Button size="kiosk" variant="outline" onClick={onDone}>
        Cancel
      </Button>
      <p className="text-center text-lg text-muted-foreground">Lost your code? Ask someone at the desk.</p>
    </form>
  );
}
