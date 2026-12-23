"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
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
  save: ServerAction<StaffInviteValues>;
  onSaved: () => void;
};

export function StaffForm({ member, roles, save, onSaved }: StaffFormProps) {
  const { run, pending, error } = useAction(save, {
    success: member ? "Access changed" : "Added. Now send them a password link",
    onSuccess: onSaved,
  });
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<StaffInviteValues>({
    resolver: zodResolver(staffInviteSchema),
    defaultValues: member ?? { fullName: "", email: "", role: "worker" },
  });
  const role = useWatch({ control, name: "role" });

  return (
    <form noValidate onSubmit={handleSubmit((values) => run(values))} className="grid grid-cols-1 gap-4">
      {member ? null : (
        <>
          <TextField label="Full name" autoComplete="off" error={errors.fullName?.message} {...register("fullName")} />
          <TextField label="Email" type="email" autoComplete="off" error={errors.email?.message} {...register("email")} />
        </>
      )}
      <SelectField label="Role" options={roles} error={errors.role?.message} {...register("role")} />
      {role === "worker" ? (
        <p className="text-sm text-muted-foreground">
          Workers see everything in the campus and can mark the register. They cannot open or close services, change the schedule, add staff or
          make announcements. Link this account to their record under &quot;Workers&quot;, so they see their own duties.
        </p>
      ) : null}
      <FormError message={error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving" : member ? "Save access" : "Invite"}
      </Button>
    </form>
  );
}
