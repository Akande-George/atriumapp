"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/molecules/FormError";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { settingsSchema, type SettingsFormValues } from "@/features/organisation/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type SettingsFormProps = { settings: SettingsFormValues; save: ServerAction<SettingsFormValues> };

export function SettingsForm({ settings, save }: SettingsFormProps) {
  const { run, pending, error } = useAction(save, { success: "Settings saved" });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SettingsFormValues>({ resolver: zodResolver(settingsSchema), defaultValues: settings });

  return (
    <form noValidate onSubmit={handleSubmit((values) => run(values))} className="grid max-w-md grid-cols-1 gap-4">
      <TextField
        label="Follow up after this many service days missed in a row"
        type="number"
        min={1}
        max={20}
        description="Children who reach this number appear on the follow-up list."
        error={errors.followUpAfterAbsences?.message}
        {...register("followUpAfterAbsences", { valueAsNumber: true })}
      />
      <FormError message={error} />
      <Button type="submit" className="w-fit" disabled={pending}>
        {pending ? "Saving" : "Save settings"}
      </Button>
    </form>
  );
}
