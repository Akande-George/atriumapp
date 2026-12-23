"use client";

import { FormError } from "@/components/molecules/FormError";
import { SelectField } from "@/components/molecules/SelectField";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { ATTENDANCE_LABELS } from "@/lib/labels";
import type { ChildAttendanceStatus } from "@/types";

export type Correction = { serviceId: string; childId: string; status: ChildAttendanceStatus; reason: string };
type CorrectionFormProps = {
  serviceId: string;
  childId: string;
  current: ChildAttendanceStatus | null;
  correct: ServerAction<Correction>;
  onSaved: () => void;
};

export function CorrectionForm({ serviceId, childId, current, correct, onSaved }: CorrectionFormProps) {
  const { run, pending, error } = useAction(correct, { success: "Attendance corrected", onSuccess: onSaved });
  const options = Object.entries(ATTENDANCE_LABELS)
    .filter(([value]) => value !== current)
    .map(([value, label]) => ({ value, label }));
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        run({ serviceId, childId, status: form.get("status") as ChildAttendanceStatus, reason: String(form.get("reason")) });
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
