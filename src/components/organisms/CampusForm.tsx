"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/molecules/FormError";
import { SelectField } from "@/components/molecules/SelectField";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { campusSchema, type CampusFormValues } from "@/features/organisation/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

const NEW_CAMPUS: CampusFormValues = { name: "", address: "", timezone: "Africa/Lagos", phoneCountryCode: "+234", logoText: "" };

type CampusFormProps = {
  campus?: CampusFormValues;
  timezones: string[];
  save: ServerAction<CampusFormValues>;
  onSaved: () => void;
};

export function CampusForm({ campus, timezones, save, onSaved }: CampusFormProps) {
  const { run, pending, error } = useAction(save, { success: "Campus saved", onSuccess: onSaved });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CampusFormValues>({ resolver: zodResolver(campusSchema), defaultValues: campus ?? NEW_CAMPUS });

  return (
    <form noValidate onSubmit={handleSubmit((values) => run(values))} className="grid grid-cols-1 gap-4">
      <TextField label="Name" error={errors.name?.message} {...register("name")} />
      <TextField label="Address" error={errors.address?.message} {...register("address")} />
      <SelectField
        label="Timezone"
        options={timezones.map((zone) => ({ value: zone, label: zone.replaceAll("_", " ") }))}
        error={errors.timezone?.message}
        {...register("timezone")}
      />
      <TextField label="Phone country code" inputMode="tel" error={errors.phoneCountryCode?.message} {...register("phoneCountryCode")} />
      <TextField label="Logo text" description="Shown under the Atrium logo." error={errors.logoText?.message} {...register("logoText")} />
      <FormError message={error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving" : "Save campus"}
      </Button>
    </form>
  );
}
