"use client";

import { OctagonAlertIcon } from "lucide-react";
import { useState } from "react";
import { DetailList } from "@/components/molecules/DetailList";
import { FormError } from "@/components/molecules/FormError";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { formatPhone } from "@/lib/phone";

type CareNotes = {
  allergies: string | null;
  medicalNotes: string | null;
  specialNeeds: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  doNotReleaseTo: string | null;
};
type CareNotesPanelProps = {
  childId: string;
  hasAlert: boolean;
  countryCode: string;
  /** Desk staff see only the pickup warning. */
  pickupWarningOnly: boolean;
  view: ServerAction<{ id: string }, CareNotes>;
};

export function CareNotesPanel({ childId, hasAlert, countryCode, pickupWarningOnly, view }: CareNotesPanelProps) {
  const [notes, setNotes] = useState<CareNotes | null>(null);
  const { run, pending, error } = useAction(view, { onSuccess: setNotes });

  if (!notes) {
    return (
      <div className="grid gap-3">
        <p className={hasAlert ? "font-medium text-destructive" : "text-muted-foreground"}>
          {hasAlert ? "This child has care notes. Read them before looking after or releasing this child." : "No allergies or care notes recorded."}
        </p>
        <FormError message={error} />
        <Button variant="outline" className="w-fit" disabled={pending} onClick={() => run({ id: childId })}>
          {pending ? "Opening" : "Show care notes"}
        </Button>
        <p className="text-sm text-muted-foreground">Each time someone opens these notes, it is recorded.</p>
      </div>
    );
  }
  const phone = notes.emergencyContactPhone && formatPhone(notes.emergencyContactPhone, countryCode);
  return (
    <div className="grid grid-cols-1 gap-6">
      {notes.doNotReleaseTo ? (
        <Alert variant="destructive">
          <OctagonAlertIcon aria-hidden />
          <AlertTitle>Do not release to</AlertTitle>
          <AlertDescription className="whitespace-pre-line">{notes.doNotReleaseTo}</AlertDescription>
        </Alert>
      ) : null}
      {pickupWarningOnly ? (
        notes.doNotReleaseTo ? null : <p>There is no pickup warning for this child.</p>
      ) : (
        <DetailList
          items={[
            { label: "Allergies", value: notes.allergies },
            { label: "Medical notes", value: notes.medicalNotes },
            { label: "Special needs", value: notes.specialNeeds },
            { label: "Emergency contact", value: [notes.emergencyContactName, phone].filter(Boolean).join(", ") },
          ]}
        />
      )}
    </div>
  );
}
