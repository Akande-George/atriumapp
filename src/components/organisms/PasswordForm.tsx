"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/molecules/FormError";
import { PasswordField } from "@/components/molecules/PasswordField";
import { Button } from "@/components/ui/button";
import { passwordSchema, type PasswordValues } from "@/features/auth/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type PasswordFormProps = { setPassword: ServerAction<PasswordValues & { link: string }> };

/** The secret part of the link is after "#" in the address. */
export function PasswordForm({ setPassword }: PasswordFormProps) {
  const { run, pending, error } = useAction(setPassword);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PasswordValues>({ resolver: zodResolver(passwordSchema), defaultValues: { password: "" } });
  return (
    <form
      method="post"
      noValidate
      onSubmit={handleSubmit(({ password }) => run({ password, link: window.location.hash.slice(1) }))}
      className="grid grid-cols-1 gap-4"
    >
      <PasswordField
        label="New password"
        autoComplete="new-password"
        description="At least 10 characters. Three or four unrelated words work well."
        error={errors.password?.message}
        {...register("password")}
      />
      <FormError message={error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving" : "Save and sign in"}
      </Button>
    </form>
  );
}
