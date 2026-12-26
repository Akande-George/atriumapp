"use client";

import { useState, type ReactNode } from "react";
import { FormError } from "@/components/molecules/FormError";
import { PickupCode } from "@/components/molecules/PickupCode";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { forgetPhoneNumber } from "@/hooks/use-saved-phone";
import type { ServerAction } from "@/lib/action-result";

type PhoneFamilyProps = {
  code: string;
  items: { id: string; firstName: string; className: string; state: "ready" | "signed_in" | "collected" }[];
  pickupAsked: boolean;
  /** Left out until the parent scans the code at the door again. */
  collect?: ServerAction<Record<string, never>, { firstNames: string[] }>;
  forget: () => Promise<void>;
  /** Announcements to read once the teacher has been told. */
  notices?: ReactNode;
  /** The first screen, for signing in someone else. */
  children: ReactNode;
};

const none = async () => ({ ok: false as const, message: "Please scan the code at the door again." });

/** What a parent sees on their own phone while their children are signed in. */
export function PhoneFamily({ code, items, pickupAsked, collect, forget, notices, children }: PhoneFamilyProps) {
  const [addingMore, setAddingMore] = useState(false);
  const { run, pending, error } = useAction(collect ?? none);

  if (addingMore) {
    return (
      <div className="grid gap-4">
        {children}
        <Button size="kiosk" variant="ghost" onClick={() => setAddingMore(false)}>
          Back to my children
        </Button>
      </div>
    );
  }
  return (
    <div className="grid gap-6">
      <h1 className="font-display text-5xl leading-none">{pickupAsked ? "We have told the teacher" : "Signed in"}</h1>
      {pickupAsked ? (
        <p role="status" className="text-xl">
          Please go to the classroom. A teacher will check who is collecting before your children leave.
        </p>
      ) : null}
      <ul className="divide-y rounded-xl border">
        {items.map((child) => (
          <li key={child.id} className="flex min-h-14 items-center justify-between gap-4 px-4 py-2">
            <span>
              <span className="block text-lg font-medium">{child.firstName}</span>
              <span className="text-muted-foreground">{child.className}</span>
            </span>
            <span className="text-sm">{child.state === "collected" ? "Collected" : "Signed in"}</span>
          </li>
        ))}
      </ul>
      <FormError message={error} />
      {collect && !pickupAsked ? (
        <Button size="kiosk" loading={pending} onClick={() => run({})}>
          {pending ? "Telling the teacher" : "Collect my children"}
        </Button>
      ) : null}
      {pickupAsked ? notices : null}
      <PickupCode code={code} />
      {pickupAsked ? null : (
        <p className="text-center text-lg">
          {collect ? "Leave this page open, or come back to it later." : "When you come to collect, scan the code at the door again."} If someone else
          is collecting, give them this pickup code.
        </p>
      )}
      {children ? (
        <Button size="kiosk" variant="outline" onClick={() => setAddingMore(true)}>
          Sign in another child
        </Button>
      ) : null}
      <form
        action={async () => {
          forgetPhoneNumber();
          await forget();
        }}
        className="text-center"
      >
        <Button type="submit" variant="ghost">
          Not your phone? Clear these details
        </Button>
      </form>
    </div>
  );
}
