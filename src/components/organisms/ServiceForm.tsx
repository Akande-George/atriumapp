"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/molecules/FormError";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { serviceSchema, type ServiceValues } from "@/features/services/schemas";
import { useAction } from "@/hooks/use-action";
import type { ActionResult } from "@/lib/action-result";

type ServiceFormProps = {
  initial: ServiceValues;
  submitLabel: string;
  save: (values: ServiceValues) => Promise<ActionResult<unknown>>;
  onSaved: (result: unknown) => void;
};

export function ServiceForm({ initial, submitLabel, save, onSaved }: ServiceFormProps) {
  const { run, pending, error } = useAction(save, { onSuccess: onSaved });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ServiceValues>({ resolver: zodResolver(serviceSchema), defaultValues: initial });
  return (
    <form noValidate onSubmit={handleSubmit((values) => run(values))} className="grid grid-cols-1 gap-4">
      <TextField
        label="Name"
        description="Use the same name each week, so reports can compare them."
        autoComplete="off"
        error={errors.name?.message}
        {...register("name")}
      />
      <TextField label="Date" type="date" error={errors.date?.message} {...register("date")} />
      <TextField label="Start time" type="time" error={errors.startTime?.message} {...register("startTime")} />
      <FormError message={error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving" : submitLabel}
      </Button>
    </form>
  );
}
