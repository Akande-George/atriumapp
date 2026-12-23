"use client";

import { OctagonAlertIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

export type ViewWarning = ServerAction<{ checkInId: string }, string | null>;
type PickupWarningProps = { checkInId: string; viewWarning: ViewWarning; onShown: () => void };

/** Loads the "do not release to" note when it is needed, and says when it is on screen. */
export function PickupWarning({ checkInId, viewWarning, onShown }: PickupWarningProps) {
  const [warning, setWarning] = useState<string | null>(null);
  const { run, error } = useAction(viewWarning, {
    onSuccess: (text) => {
      setWarning(text ?? "The warning has just been removed.");
      onShown();
    },
  });
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    run({ checkInId });
  });

  if (error) {
    return (
      <div className="grid gap-3">
        <FormError message={error} />
        <Button type="button" variant="outline" onClick={() => run({ checkInId })}>
          Load the pickup warning again
        </Button>
      </div>
    );
  }
  return (
    <Alert variant="destructive" className="border-2 border-destructive">
      <OctagonAlertIcon aria-hidden />
      <AlertTitle className="text-base font-bold">Do not release to</AlertTitle>
      <AlertDescription className="text-base whitespace-pre-line">{warning ?? "Loading the warning"}</AlertDescription>
    </Alert>
  );
}
