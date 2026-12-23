"use client";

import { FormError } from "@/components/molecules/FormError";
import { SelectField } from "@/components/molecules/SelectField";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type CorrectionFormProps = {
  /** Each status with its words. The saved one is left out of the choices. */
  labels: Record<string, string>;
  current: string | null;
  correct: ServerAction<{ status: string; reason: string }>;
  onSaved: () => void;
};

export function CorrectionForm({ labels, current, correct, onSaved }: CorrectionFormProps) {
  const { run, pending, error } = useAction(correct, { success: "Attendance corrected", onSuccess: onSaved });
  const options = Object.entries(labels)
    .filter(([value]) => value !== current)
    .map(([value, label]) => ({ value, label }));
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        run({ status: String(form.get("status")), reason: String(form.get("reason")) });
      }}
    >
      <SelectField label="Change to" name="status" options={options} />
      <TextField label="Reason" name="reason" description="Do not write names or health details." required maxLength={200} autoComplete="off" />
      <FormError message={error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving" : "Save correction"}
      </Button>
    </form>
  );
}
