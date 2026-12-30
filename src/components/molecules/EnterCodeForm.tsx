"use client";

import { useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { isWholeCode, PickupCodeField } from "@/components/molecules/PickupCodeField";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type EnterCodeFormProps = { serviceId: string; enterCode: ServerAction<{ serviceId: string; code: string }> };

/** For staff, when the person collecting has no phone and says their code. */
export function EnterCodeForm({ serviceId, enterCode }: EnterCodeFormProps) {
  const [code, setCode] = useState("");
  const { run, pending, error } = useAction(enterCode, { success: "Code accepted. The children are at the top.", onSuccess: () => setCode("") });
  return (
    <form
      className="grid max-w-md gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        run({ serviceId, code });
      }}
    >
      <div className="flex items-end gap-3">
        <PickupCodeField value={code} onValueChange={setCode} />
        <Button type="submit" variant="outline" disabled={!isWholeCode(code)} loading={pending}>
          Enter code
        </Button>
      </div>
      <FormError message={error} />
    </form>
  );
}
