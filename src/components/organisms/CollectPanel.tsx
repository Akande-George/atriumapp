"use client";

import { useState, type ReactNode } from "react";
import { FormError } from "@/components/molecules/FormError";
import { PinInput } from "@/components/molecules/PinInput";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { useIdleReset } from "@/hooks/use-countdown";
import type { ServerAction } from "@/lib/action-result";

type CollectPanelProps = {
  requestPickup: ServerAction<{ code: string }, { firstNames: string[] }>;
  onDone: () => void;
  /** Announcements to read once the teacher has been told. */
  notices?: ReactNode;
  ownPhone?: boolean;
};

const names = new Intl.ListFormat("en-GB");

/** Tells the teacher the family is here. The child is signed out only when the teacher confirms. */
export function CollectPanel({ requestPickup, onDone, notices, ownPhone = false }: CollectPanelProps) {
  const [code, setCode] = useState("");
  const [firstNames, setFirstNames] = useState<string[] | null>(null);
  const { run, pending, error } = useAction(requestPickup, { onSuccess: (result) => setFirstNames(result.firstNames) });
  const hasNotices = Boolean(notices);
  // Longer when there is something to read, and a touch to scroll starts the time again.
  useIdleReset(ownPhone ? null : !firstNames ? 60 : hasNotices ? 40 : 20, onDone, !firstNames || hasNotices);

  if (firstNames) {
    return (
      <div className="page-enter grid gap-6 text-center">
        <h1 className="font-display text-5xl leading-none">We have told the teacher</h1>
        <p role="status" className="text-2xl">
          Please go to the classroom to collect {names.format(firstNames)}.
        </p>
        <p className="text-lg text-muted-foreground">A teacher will check who is collecting before your children leave.</p>
        {notices}
        <Button size="kiosk" className="sticky bottom-4" onClick={onDone}>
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
