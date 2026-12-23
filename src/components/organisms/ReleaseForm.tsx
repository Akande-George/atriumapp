"use client";

import { OctagonAlertIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { formatPhone } from "@/lib/phone";

export type CollectorOption = { id: string; fullName: string; relationship: string; phone: string; photoFileId: string | null };
type ReleaseFormProps = {
  checkInId: string;
  childName: string;
  countryCode: string;
  collectors: CollectorOption[];
  hasWarning: boolean;
  viewWarning: ServerAction<{ checkInId: string }, string | null>;
  release: ServerAction<{ checkInId: string; collectorId: string }>;
  onReleased: () => void;
};

/** Nobody is chosen at first, and a warning must be on screen before the child can be released. */
export function ReleaseForm({ checkInId, childName, countryCode, collectors, hasWarning, viewWarning, release, onReleased }: ReleaseFormProps) {
  const [collectorId, setCollectorId] = useState("");
  const [warning, setWarning] = useState<string | null>(null);
  const { run: loadWarning, error: warningError } = useAction(viewWarning, { onSuccess: setWarning });
  const { run, pending, error } = useAction(release, { success: `${childName} has been signed out`, onSuccess: onReleased });
  const asked = useRef(false);

  useEffect(() => {
    if (!hasWarning || asked.current) return;
    asked.current = true;
    loadWarning({ checkInId });
  });

  return (
    <form
      className="grid grid-cols-1 gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        run({ checkInId, collectorId });
      }}
    >
      {hasWarning ? (
        <Alert variant="destructive">
          <OctagonAlertIcon aria-hidden />
          <AlertTitle>Do not release to</AlertTitle>
          <AlertDescription className="whitespace-pre-line">{warning ?? "Loading the warning"}</AlertDescription>
        </Alert>
      ) : null}
      {warningError ? (
        <>
          <FormError message={warningError} />
          <Button type="button" variant="outline" onClick={() => loadWarning({ checkInId })}>
            Load the warning again
          </Button>
        </>
      ) : null}
      <fieldset>
        <legend className="mb-2 font-medium">Who is collecting?</legend>
        <div className="divide-y rounded-xl border">
          {collectors.map((person) => (
            <label key={person.id} className="flex min-h-16 cursor-pointer items-center gap-3 px-4 py-2 has-checked:bg-accent">
              <input
                type="radio"
                name="collector"
                value={person.id}
                checked={collectorId === person.id}
                onChange={() => setCollectorId(person.id)}
                className="size-5 shrink-0 accent-primary"
              />
              <Avatar size="lg">
                {person.photoFileId ? <AvatarImage src={`/files/${person.photoFileId}`} alt="" /> : null}
                <AvatarFallback>{person.fullName[0]}</AvatarFallback>
              </Avatar>
              <span className="min-w-0">
                <span className="block font-medium">{person.fullName}</span>
                <span className="block text-sm text-muted-foreground">
                  {person.relationship}, {formatPhone(person.phone, countryCode)}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-sm text-muted-foreground">If the person is not listed, do not release the child. Ask a coordinator.</p>
      <FormError message={error} />
      <Button type="submit" size="lg" disabled={!collectorId || pending || (hasWarning && warning === null)}>
        {pending ? "Waiting for confirmation" : "Confirm pickup"}
      </Button>
    </form>
  );
}
