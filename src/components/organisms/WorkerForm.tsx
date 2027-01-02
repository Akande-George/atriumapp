"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/molecules/FormError";
import { SelectField, type SelectOption } from "@/components/molecules/SelectField";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { ownDetailsSchema, workerSchema, type WorkerValues } from "@/features/workers/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { MONTH_NAMES } from "@/lib/dates";

type WorkerFormProps = {
  initial: WorkerValues;
  /** Left out for people who may not manage accounts. */
  accounts?: SelectOption[];
  save: ServerAction<WorkerValues, unknown>;
  /** True when workers fill in their own details. */
  isOwn?: boolean;
  onSaved?: () => void;
};

export function WorkerForm({ initial, accounts, save, isOwn = false, onSaved }: WorkerFormProps) {
  const { run, pending, error } = useAction(save, { onSuccess: onSaved });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(isOwn ? ownDetailsSchema : workerSchema, undefined, { raw: true }), defaultValues: initial });

  return (
    <form noValidate onSubmit={handleSubmit((values) => run(values as WorkerValues))} className="grid max-w-2xl grid-cols-1 gap-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Full name" autoComplete="off" error={errors.fullName?.message} {...register("fullName")} />
        <TextField label="Role" description="For example, Teacher or Helper" error={errors.roleTitle?.message} {...register("roleTitle")} />
        <TextField label="Phone" type="tel" autoComplete="off" error={errors.phone?.message} {...register("phone")} />
        <TextField label="Email (optional)" type="email" autoComplete="off" error={errors.email?.message} {...register("email")} />
      </div>
      <fieldset>
        <legend className="mb-3 text-sm font-medium">{isOwn ? "Birthday (the year is optional)" : "Birthday (optional)"}</legend>
        <div className="grid grid-cols-3 gap-3">
          <TextField label="Day" inputMode="numeric" maxLength={2} error={errors.birthDay?.message} {...register("birthDay")} />
          <SelectField
            label="Month"
            placeholder="Choose"
            options={MONTH_NAMES.map((name, index) => ({ value: String(index + 1), label: name }))}
            error={errors.birthMonth?.message}
            {...register("birthMonth")}
          />
          <TextField label="Year" inputMode="numeric" maxLength={4} error={errors.birthYear?.message} {...register("birthYear")} />
        </div>
      </fieldset>
      <TextField label="Date joined" description={isOwn ? "When you started serving. Your best guess is fine." : undefined} type="date" error={errors.dateJoined?.message} {...register("dateJoined")} />
      {accounts ? (
        <SelectField
          label="Sign-in account (optional)"
          placeholder="No account"
          options={accounts}
          error={errors.staffId?.message}
          {...register("staffId")}
        />
      ) : null}
      <FormError message={error} />
      <Button type="submit" size="lg" className="w-fit" loading={pending}>
        {pending ? "Saving" : isOwn ? "Save my details" : "Save worker"}
      </Button>
    </form>
  );
}
