"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/molecules/FormError";
import { PasswordField } from "@/components/molecules/PasswordField";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { signInSchema, type SignInValues } from "@/features/auth/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type LoginFormProps = {
  signIn: ServerAction<SignInValues>;
  /** False when email is not set up. */
  canReset: boolean;
};

export function LoginForm({ signIn, canReset }: LoginFormProps) {
  const { run, pending, error } = useAction(signIn);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignInValues>({ resolver: zodResolver(signInSchema), defaultValues: { email: "", password: "" } });
  return (
    // "post" keeps the password out of the address if someone submits before the page is ready.
    <form method="post" noValidate onSubmit={handleSubmit((values) => run(values))} className="grid grid-cols-1 gap-4">
      <TextField label="Email" type="email" autoComplete="username" error={errors.email?.message} {...register("email")} />
      <PasswordField label="Password" autoComplete="current-password" error={errors.password?.message} {...register("password")} />
      <FormError message={error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Signing in" : "Sign in"}
      </Button>
      {canReset ? (
        <Button asChild variant="ghost">
          <Link href="/forgot-password">Forgot your password?</Link>
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">Forgot your password? Ask your campus admin or HOD for a new password link.</p>
      )}
    </form>
  );
}
