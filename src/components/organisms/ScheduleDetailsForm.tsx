"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/molecules/FormError";
import { TextAreaField } from "@/components/molecules/TextAreaField";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { scheduleDetailsSchema, type ScheduleDetailsValues } from "@/features/schedules/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type ScheduleDetailsFormProps = {
  serviceId: string;
  initial: ScheduleDetailsValues;
  save: ServerAction<{ serviceId: string; details: ScheduleDetailsValues }>;
};

export function ScheduleDetailsForm({ serviceId, initial, save }: ScheduleDetailsFormProps) {
  const { run, pending, error } = useAction(save, { success: "Details saved" });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(scheduleDetailsSchema, undefined, { raw: true }), defaultValues: initial });

  return (
    <form
      noValidate
      onSubmit={handleSubmit((details) => run({ serviceId, details: details as ScheduleDetailsValues }))}
      className="grid max-w-2xl grid-cols-1 gap-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Team" description="For example, Team C" autoComplete="off" error={errors.team?.message} {...register("team")} />
        <TextField label="Resumption time" type="time" error={errors.arrivalTime?.message} {...register("arrivalTime")} />
      </div>
      <TextField label="Dress code" autoComplete="off" error={errors.dressCode?.message} {...register("dressCode")} />
      <TextAreaField label="Note to the team" rows={2} error={errors.note?.message} {...register("note")} />
      <FormError message={error} />
      <Button type="submit" className="w-fit" disabled={pending}>
        {pending ? "Saving" : "Save details"}
      </Button>
    </form>
  );
}
