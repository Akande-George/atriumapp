"use client";

import { useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { TextField } from "@/components/molecules/TextField";
import type { ReleaseChild } from "@/components/organisms/CollectorFields";
import { PickupWarning, type ViewWarning } from "@/components/organisms/PickupWarning";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

export type SignOutGoneHome = ServerAction<{ checkInIds: string[]; reason: string; haveLeft: boolean }>;
type GoneHomeFormProps = { items: ReleaseChild[]; viewWarning: ViewWarning; signOut: SignOutGoneHome; onSignedOut: () => void };

/** For children who left without a pickup being recorded, all in one step. The HOD and admins only. */
export function GoneHomeForm({ items, viewWarning, signOut, onSignedOut }: GoneHomeFormProps) {
  const [warningsShown, setWarningsShown] = useState<string[]>([]);
  const [haveLeft, setHaveLeft] = useState(false);
  const what = items.length === 1 ? "1 child" : `${items.length} children`;
  const { run, pending, error } = useAction(signOut, {
    success: items.length === 1 ? "1 child has been signed out" : `${what} have been signed out`,
    onSuccess: onSignedOut,
  });
  const warned = items.filter((item) => item.hasWarning);
  return (
    <form
      className="grid grid-cols-1 gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const reason = String(new FormData(event.currentTarget).get("reason"));
        run({ checkInIds: items.map((item) => item.checkInId), reason, haveLeft });
      }}
    >
      <p>The record will say that nobody noted who collected them. If a child is still here, choose who is collecting instead.</p>
      <ul aria-label="Children to sign out" className="max-h-48 divide-y overflow-y-auto rounded-xl border" tabIndex={0}>
        {items.map((item) => (
          <li key={item.checkInId} className="px-4 py-2">
            {item.name}
          </li>
        ))}
      </ul>
      {warned.map((item) => (
        <div key={item.checkInId} className="grid gap-2">
          <p className="font-medium">{item.name}</p>
          <PickupWarning
            checkInId={item.checkInId}
            viewWarning={viewWarning}
            onShown={() => setWarningsShown((current) => [...current, item.checkInId])}
          />
        </div>
      ))}
      <TextField
        label="Reason"
        name="reason"
        description="Do not write names here."
        defaultValue="Went home before the pickup was recorded"
        required
        maxLength={200}
        autoComplete="off"
      />
      <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
        <input
          type="checkbox"
          checked={haveLeft}
          onChange={(event) => setHaveLeft(event.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-primary"
        />
        I have checked that {items.length === 1 ? "this child has" : "all these children have"} left safely
      </label>
      <FormError message={error} />
      <Button type="submit" size="lg" disabled={!haveLeft || !warned.every((item) => warningsShown.includes(item.checkInId))} loading={pending}>
        {pending ? "Signing out" : `Sign out ${what}`}
      </Button>
    </form>
  );
}
