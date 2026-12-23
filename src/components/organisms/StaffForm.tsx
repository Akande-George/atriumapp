"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { CheckboxGroupField } from "@/components/molecules/CheckboxGroupField";
import { FormError } from "@/components/molecules/FormError";
import { SelectField, type SelectOption } from "@/components/molecules/SelectField";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { staffInviteSchema, type StaffInviteValues } from "@/features/organisation/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type StaffFormProps = {
  /** Left out when inviting someone new. */
  member?: StaffInviteValues;
  roles: SelectOption[];
  blocks: SelectOption[];
  save: ServerAction<StaffInviteValues>;
  onSaved: () => void;
};

export function StaffForm({ member, roles, blocks, save, onSaved }: StaffFormProps) {
  const { run, pending, error } = useAction(save, {
    success: member ? "Access changed" : "Invitation recorded",
    onSuccess: onSaved,
  });
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<StaffInviteValues>({
    resolver: zodResolver(staffInviteSchema),
    defaultValues: member ?? { fullName: "", email: "", role: "worker", blockIds: [] },
  });
  const role = useWatch({ control, name: "role" });

  function submit(values: StaffInviteValues) {
    // With one block there is nothing to choose, so the block question is not shown.
    const onlyBlock = values.role === "coordinator" && blocks.length === 1;
    run(onlyBlock ? { ...values, blockIds: [blocks[0].value] } : values);
  }

  return (
    <form noValidate onSubmit={handleSubmit(submit)} className="grid grid-cols-1 gap-4">
      {member ? null : (
        <>
          <TextField label="Full name" autoComplete="off" error={errors.fullName?.message} {...register("fullName")} />
          <TextField label="Email" type="email" autoComplete="off" error={errors.email?.message} {...register("email")} />
        </>
      )}
      <SelectField label="Role" options={roles} error={errors.role?.message} {...register("role")} />
      {role === "coordinator" && blocks.length > 1 ? (
        <CheckboxGroupField legend="Blocks they look after" options={blocks} {...register("blockIds")} />
      ) : null}
      {role === "worker" ? (
        <p className="text-sm text-muted-foreground">
          Workers have no fixed class. Link this account to their record under &quot;Workers&quot;, then put them on the schedule of each service.
        </p>
      ) : null}
      <FormError message={error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving" : member ? "Save access" : "Invite"}
      </Button>
    </form>
  );
}
