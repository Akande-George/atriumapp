"use client";

import { useState } from "react";
import { StatusDot } from "@/components/atoms/StatusDot";
import { FormDialog } from "@/components/molecules/FormDialog";
import { FormError } from "@/components/molecules/FormError";
import { SelectField } from "@/components/molecules/SelectField";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { formatDate } from "@/lib/dates";
import type { ConsentKind } from "@/types";

const LABELS: Record<ConsentKind, string> = { data: "Keeping details", photo: "Using photos" };

type ConsentPanelProps = {
  childId: string;
  consents: { kind: ConsentKind; granted: boolean; givenBy: string; recordedOn: string; recordedByName: string }[];
  /** Left out for people who may only look. */
  record?: ServerAction<{ id: string; kind: ConsentKind; granted: boolean; givenBy: string }>;
};

export function ConsentPanel({ childId, consents, record }: ConsentPanelProps) {
  const [editing, setEditing] = useState<ConsentKind | null>(null);
  const { run, pending, error } = useAction(record ?? (async () => ({ ok: false as const, message: "" })), {
    success: "Answer recorded",
    onSuccess: () => setEditing(null),
  });

  return (
    <>
      <ul className="divide-y rounded-xl border">
        {(["data", "photo"] as const).map((kind) => {
          const answer = consents.find((item) => item.kind === kind);
          return (
            <li key={kind} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-medium">{LABELS[kind]}</p>
                <StatusDot
                  tone={!answer ? "warning" : answer.granted ? "success" : "danger"}
                  label={!answer ? "Not asked yet" : answer.granted ? "Agreed" : "Refused"}
                />
                {answer ? (
                  <p className="text-sm text-muted-foreground">
                    {answer.givenBy}, {formatDate(answer.recordedOn)}. Recorded by {answer.recordedByName}.
                  </p>
                ) : null}
              </div>
              {record ? (
                <Button variant="outline" onClick={() => setEditing(kind)} aria-label={`Record a new answer for ${LABELS[kind].toLowerCase()}`}>
                  Record answer
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
      <FormDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing ? LABELS[editing] : ""}
        description={editing === "photo" ? "If the answer is no, the child's photo is removed." : "Earlier answers are kept in the record."}
      >
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            if (editing) run({ id: childId, kind: editing, granted: form.get("granted") === "yes", givenBy: String(form.get("givenBy")) });
          }}
        >
          <SelectField
            label="Answer"
            name="granted"
            options={[
              { value: "yes", label: "Yes, they agree" },
              { value: "no", label: "No, they refuse" },
            ]}
          />
          <TextField label="Who answered?" name="givenBy" required maxLength={80} autoComplete="off" />
          <FormError message={error} />
          <Button type="submit" disabled={pending}>
            {pending ? "Saving" : "Save answer"}
          </Button>
        </form>
      </FormDialog>
    </>
  );
}
