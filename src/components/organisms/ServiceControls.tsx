"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormDialog } from "@/components/molecules/FormDialog";
import { FormError } from "@/components/molecules/FormError";
import { ServiceForm } from "@/components/organisms/ServiceForm";
import { Button } from "@/components/ui/button";
import type { ServiceValues } from "@/features/services/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type NewServiceProps = { mode: "new"; initial: ServiceValues; create: ServerAction<ServiceValues, string> };
type EditServiceProps = {
  mode: "edit";
  serviceId: string;
  initial: ServiceValues;
  update: ServerAction<ServiceValues & { id: string }>;
  close: ServerAction<{ id: string }>;
};

/** Opens a new service, or edits and closes one that is open. */
export function ServiceControls(props: NewServiceProps | EditServiceProps) {
  const router = useRouter();
  const [open, setOpen] = useState<"form" | "close" | null>(null);
  const hide = () => setOpen(null);
  const closing = useAction(props.mode === "edit" ? props.close : async () => ({ ok: false as const, message: "" }), {
    success: "Service closed",
    onSuccess: hide,
  });

  if (props.mode === "new") {
    return (
      <>
        <Button onClick={() => setOpen("form")}>Open a service</Button>
        <FormDialog open={open === "form"} onClose={hide} title="Open a service" description="The register is ready as soon as you save.">
          <ServiceForm
            initial={props.initial}
            submitLabel="Open service"
            save={props.create}
            onSaved={(id) => router.push(`/services/${String(id)}`)}
          />
        </FormDialog>
      </>
    );
  }
  return (
    <>
      <Button variant="outline" onClick={() => setOpen("form")}>
        Edit
      </Button>
      <Button onClick={() => setOpen("close")}>Close service</Button>
      <FormDialog open={open === "form"} onClose={hide} title="Edit service" description="The date cannot change once the register has been started.">
        <ServiceForm
          initial={props.initial}
          submitLabel="Save changes"
          save={(values) => props.update({ ...values, id: props.serviceId })}
          onSaved={hide}
        />
      </FormDialog>
      <FormDialog
        open={open === "close"}
        onClose={hide}
        title="Close this service?"
        description="Every child or worker on the schedule without a mark becomes absent. After this, only a coordinator or admin can correct the register."
      >
        <FormError message={closing.error} />
        <Button disabled={closing.pending} onClick={() => closing.run({ id: props.serviceId })}>
          {closing.pending ? "Closing" : "Close service"}
        </Button>
      </FormDialog>
    </>
  );
}
