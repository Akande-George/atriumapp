"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { FormError } from "@/components/molecules/FormError";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { personSchema, type PersonValues } from "@/features/children/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type PersonFormProps = {
  person?: PersonValues;
  /** Pickup people do not need a WhatsApp number or email. */
  withContactDetails: boolean;
  save: ServerAction<PersonValues>;
  onSaved: () => void;
};

export function PersonForm({ person, withContactDetails, save, onSaved }: PersonFormProps) {
  const { run, pending, error } = useAction(save, { success: "Saved", onSuccess: onSaved });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PersonValues, unknown, z.output<typeof personSchema>>({
    resolver: zodResolver(personSchema),
    defaultValues: person ?? { fullName: "", relationship: "", phone: "", whatsapp: "", email: "" },
  });
  return (
    <form noValidate onSubmit={handleSubmit((values) => run(values))} className="grid grid-cols-1 gap-4">
      <TextField label="Full name" autoComplete="off" error={errors.fullName?.message} {...register("fullName")} />
      <TextField
        label="Relationship"
        placeholder="For example, aunt"
        autoComplete="off"
        error={errors.relationship?.message}
        {...register("relationship")}
      />
      <TextField label="Phone" type="tel" autoComplete="off" error={errors.phone?.message} {...register("phone")} />
      {withContactDetails ? (
        <>
          <TextField label="WhatsApp number" type="tel" autoComplete="off" error={errors.whatsapp?.message} {...register("whatsapp")} />
          <TextField label="Email" type="email" autoComplete="off" error={errors.email?.message} {...register("email")} />
        </>
      ) : null}
      <FormError message={error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving" : "Save"}
      </Button>
    </form>
  );
}
