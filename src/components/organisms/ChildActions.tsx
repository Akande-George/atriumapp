"use client";

import { useState } from "react";
import { FormDialog } from "@/components/molecules/FormDialog";
import { FormError } from "@/components/molecules/FormError";
import { SelectField, type SelectOption } from "@/components/molecules/SelectField";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import type { ChildStatus } from "@/types";

type ChildActionsProps = {
  childId: string;
  name: string;
  status: ChildStatus;
  /** Every class except the child's own. */
  classes: SelectOption[];
  changeClass: ServerAction<{ id: string; classId: string; reason: string }>;
  setStatus: ServerAction<{ id: string; status: "active" | "inactive" }>;
  /** Admins only. */
  deleteChild?: ServerAction<{ id: string; typedName: string }>;
};

export function ChildActions({ childId, name, status, classes, changeClass, setStatus, deleteChild }: ChildActionsProps) {
  const [open, setOpen] = useState<"class" | "delete" | null>(null);
  const close = () => setOpen(null);
  const move = useAction(changeClass, { success: "Class changed", onSuccess: close });
  const activity = useAction(setStatus, { success: status === "active" ? "Made inactive" : "Made active" });
  const removal = useAction(deleteChild ?? (async () => ({ ok: false as const, message: "" })));

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" onClick={() => setOpen("class")}>
          Change class
        </Button>
        <Button
          variant="outline"
          disabled={activity.pending}
          onClick={() => activity.run({ id: childId, status: status === "active" ? "inactive" : "active" })}
        >
          {status === "active" ? "Make inactive" : "Make active"}
        </Button>
        {deleteChild ? (
          <Button variant="destructive" onClick={() => setOpen("delete")}>
            Delete permanently
          </Button>
        ) : null}
      </div>
      <FormError message={activity.error} />

      <FormDialog open={open === "class"} onClose={close} title="Change class" description="Past attendance keeps the class of that day.">
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            move.run({ id: childId, classId: String(form.get("classId")), reason: String(form.get("reason")) });
          }}
        >
          <SelectField label="New class" name="classId" placeholder="Choose a class" options={classes} required />
          <TextField label="Reason" name="reason" required maxLength={200} autoComplete="off" />
          <FormError message={move.error} />
          <Button type="submit" disabled={move.pending}>
            {move.pending ? "Saving" : "Change class"}
          </Button>
        </form>
      </FormDialog>

      <FormDialog
        open={open === "delete"}
        onClose={close}
        title="Delete this record permanently"
        description="Use this only when a parent asks for their child's data to be removed. It also removes attendance and cannot be undone."
      >
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            removal.run({ id: childId, typedName: String(new FormData(event.currentTarget).get("typedName")) });
          }}
        >
          <TextField label={`Type "${name}" to confirm`} name="typedName" required autoComplete="off" />
          <FormError message={removal.error} />
          <Button type="submit" variant="destructive" disabled={removal.pending}>
            {removal.pending ? "Deleting" : "Delete permanently"}
          </Button>
        </form>
      </FormDialog>
    </div>
  );
}
