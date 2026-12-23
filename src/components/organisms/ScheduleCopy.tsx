"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { CheckboxGroupField } from "@/components/molecules/CheckboxGroupField";
import { FormDialog } from "@/components/molecules/FormDialog";
import { FormError } from "@/components/molecules/FormError";
import type { SelectOption } from "@/components/molecules/SelectField";
import { Button } from "@/components/ui/button";
import { copySchema } from "@/features/schedules/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type Skip = { workerName: string; serviceId: string; reason: "inactive" | "reception" };
type ScheduleCopyProps = {
  serviceId: string;
  /** The other open services, with how many people each one has now. */
  services: (SelectOption & { people: number })[];
  /** True for a coordinator, who does not plan reception or other blocks. */
  leavesReception: boolean;
  copy: ServerAction<{ serviceId: string; targetIds: string[] }, Skip[]>;
};

const REASONS = { inactive: "not active on that day", reception: "already at reception" };

/** Plan one service, then use the same schedule for others in one step. */
export function ScheduleCopy({ serviceId, services, leavesReception, copy }: ScheduleCopyProps) {
  const [open, setOpen] = useState(false);
  const [skipped, setSkipped] = useState<Skip[]>([]);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ resolver: zodResolver(copySchema), defaultValues: { targetIds: [] as string[] } });
  const { run, pending, error } = useAction(copy, {
    onSuccess: (left) => {
      toast.success("Schedule copied");
      setSkipped(left);
      if (left.length === 0) close();
    },
  });

  function close() {
    setOpen(false);
    setSkipped([]);
    reset();
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Use for other services
      </Button>
      <FormDialog
        open={open}
        onClose={close}
        title="Use for other services"
        description="Give other services the same rows and people. You can still change each one afterwards."
      >
        {skipped.length > 0 ? (
          <div className="grid gap-4">
            <p>The schedule was copied, but these people were left out:</p>
            <ul className="grid gap-2 text-sm">
              {skipped.map((item) => (
                <li key={`${item.serviceId} ${item.workerName}`}>
                  <span className="font-semibold">{item.workerName}</span>, {REASONS[item.reason]}:{" "}
                  {services.find((service) => service.value === item.serviceId)?.label}
                </li>
              ))}
            </ul>
            <Button className="w-fit" onClick={close}>
              Done
            </Button>
          </div>
        ) : services.length === 0 ? (
          <div className="grid gap-4">
            <p>There are no other open services. Add them first. They can be for days that are still to come.</p>
            <Button asChild className="w-fit">
              <Link href="/services">Go to services</Link>
            </Button>
          </div>
        ) : (
          <form noValidate onSubmit={handleSubmit(({ targetIds }) => run({ serviceId, targetIds }))} className="grid grid-cols-1 gap-4">
            <CheckboxGroupField
              legend="Services"
              options={services.map(({ value, label, people }) => ({
                value,
                label: people === 0 ? label : `${label} (${people} on the schedule now)`,
              }))}
              error={errors.targetIds?.message}
              {...register("targetIds")}
            />
            <p className="text-sm text-muted-foreground">
              {leavesReception
                ? "Your rows on those schedules are replaced. Reception and other blocks stay as they are."
                : "The rows and people already on those schedules are replaced."}{" "}
              The resumption time is copied only to services that start at the same time.
            </p>
            <FormError message={error} />
            <Button type="submit" className="w-fit" disabled={pending}>
              {pending ? "Copying" : "Copy schedule"}
            </Button>
          </form>
        )}
      </FormDialog>
    </>
  );
}
