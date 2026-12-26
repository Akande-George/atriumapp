"use client";

import { useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { PinInput } from "@/components/molecules/PinInput";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type FamilyPinFormProps = { familyId: string; hasPin: boolean; setPin: ServerAction<{ familyId: string; pin: string }> };

export function FamilyPinForm({ familyId, hasPin, setPin }: FamilyPinFormProps) {
  const [pin, setPinValue] = useState("");
  const { run, pending, error } = useAction(setPin, { success: "PIN saved", onSuccess: () => setPinValue("") });
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        run({ familyId, pin });
      }}
    >
      <PinInput label={hasPin ? "New PIN" : "PIN"} value={pin} onValueChange={setPinValue} />
      <FormError message={error} />
      <Button type="submit" variant="outline" className="w-fit" disabled={pin.length !== 4} loading={pending}>
        {pending ? "Saving" : hasPin ? "Replace PIN" : "Set PIN"}
      </Button>
    </form>
  );
}
