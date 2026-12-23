"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/molecules/FormError";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { emailSchema, type EmailValues } from "@/features/auth/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type ForgotPasswordFormProps = { requestLink: ServerAction<EmailValues> };

export function ForgotPasswordForm({ requestLink }: ForgotPasswordFormProps) {
  const [asked, setAsked] = useState(false);
  const { run, pending, error } = useAction(requestLink, { onSuccess: () => setAsked(true) });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<EmailValues>({ resolver: zodResolver(emailSchema), defaultValues: { email: "" } });
  return (
    <form method="post" noValidate onSubmit={handleSubmit((values) => run(values))} className="grid grid-cols-1 gap-4">
      <TextField label="Email" type="email" autoComplete="username" error={errors.email?.message} {...register("email")} />
      <FormError message={error} />
      <p role="status" className={asked && !error ? "rounded-lg border p-4" : "sr-only"}>
        {asked && !error ? "If that address has an account, a link is on its way. It works for 1 hour. Look in the spam folder too. You can get up to 3 links an hour." : ""}
      </p>
      <Button type="submit" disabled={pending}>
        {pending ? "Sending" : asked ? "Send again" : "Email me a link"}
      </Button>
    </form>
  );
}
