"use client";

import { StatusDot } from "@/components/atoms/StatusDot";
import { FormError } from "@/components/molecules/FormError";
import { PickupCode } from "@/components/molecules/PickupCode";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

export type PhonePassView = { code: string; firstNames: string[]; isAsked: boolean };
type PhonePassProps = { pass: PhonePassView; receive: ServerAction<{ code: string }, unknown>; onTold: () => void };

/** The code this phone was given, with one button to collect. */
export function PhonePass({ pass, receive, onTold }: PhonePassProps) {
  const { run, pending, error } = useAction(receive, { onSuccess: onTold });
  return (
    <section className="grid gap-4" aria-label={`Pickup code for ${pass.firstNames.join(" and ")}`}>
      <PickupCode code={pass.code} />
      <p className="text-xl font-semibold break-words">{pass.firstNames.join(", ")}</p>
      <FormError message={error} />
      {pass.isAsked ? (
        <StatusDot tone="success" label="The teacher knows you are here" />
      ) : (
        <Button size="kiosk" loading={pending} onClick={() => run({ code: pass.code })}>
          {pending ? "Telling the teacher" : "Receive children"}
        </Button>
      )}
    </section>
  );
}
