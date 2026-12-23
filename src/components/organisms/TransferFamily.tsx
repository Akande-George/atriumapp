"use client";

import { useState } from "react";
import { FormDialog } from "@/components/molecules/FormDialog";
import { FormError } from "@/components/molecules/FormError";
import { SelectField, type SelectOption } from "@/components/molecules/SelectField";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type TransferFamilyProps = {
  familyId: string;
  campuses: SelectOption[];
  transfer: ServerAction<{ familyId: string; toCampusId: string }>;
};

export function TransferFamily({ familyId, campuses, transfer }: TransferFamilyProps) {
  const [open, setOpen] = useState(false);
  const { run, pending, error } = useAction(transfer);
  return (
    <>
      <Button variant="outline" className="w-fit" onClick={() => setOpen(true)}>
        Move to another campus
      </Button>
      <FormDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Move this family to another campus"
        description="Parents, pickup people and children all move. Past attendance stays with this campus."
      >
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            run({ familyId, toCampusId: String(new FormData(event.currentTarget).get("toCampusId")) });
          }}
        >
          <SelectField label="New campus" name="toCampusId" placeholder="Choose a campus" options={campuses} required />
          <FormError message={error} />
          <Button type="submit" disabled={pending}>
            {pending ? "Moving" : "Move family"}
          </Button>
        </form>
      </FormDialog>
    </>
  );
}
