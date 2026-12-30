"use client";

import { useState } from "react";
import { FormDialog } from "@/components/molecules/FormDialog";
import { FormError } from "@/components/molecules/FormError";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type DeleteServiceProps = {
  serviceId: string;
  name: string;
  /** Written out, because services on different days often share a name. */
  date: string;
  present: number;
  deleteService: ServerAction<{ id: string; typedName: string }>;
};

/** The HOD and admins only. */
export function DeleteService({ serviceId, name, date, present, deleteService }: DeleteServiceProps) {
  const [open, setOpen] = useState(false);
  const { run, pending, error } = useAction(deleteService);
  return (
    <>
      <Button variant="destructive" className="w-fit" onClick={() => setOpen(true)}>
        Delete service
      </Button>
      <FormDialog open={open} onClose={() => setOpen(false)} title="Delete this service permanently" description={`${name}, ${date}`}>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            run({ id: serviceId, typedName: String(new FormData(event.currentTarget).get("typedName")) });
          }}
        >
          <p>
            This deletes its register ({present === 1 ? "1 child" : `${present} children`} present), sign-ins and pickups, worker attendance, schedule, class
            reports and service report. Children, workers and lessons stay. It cannot be undone.
          </p>
          <TextField label={`Type "${name}" to confirm`} name="typedName" required autoComplete="off" />
          <FormError message={error} />
          <Button type="submit" variant="destructive" loading={pending}>
            {pending ? "Deleting" : "Delete permanently"}
          </Button>
        </form>
      </FormDialog>
    </>
  );
}
