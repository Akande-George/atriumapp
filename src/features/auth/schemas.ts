import { z } from "zod";

export const signInSchema = z.object({
  email: z.email("Enter your email address."),
  password: z.string().min(1, "Enter your password.").max(200),
});
export type SignInValues = z.infer<typeof signInSchema>;

export const emailSchema = signInSchema.pick({ email: true });
export type EmailValues = z.infer<typeof emailSchema>;

export const passwordSchema = z.object({
  // Supabase reads no more than 72 characters.
  password: z.string().min(10, "Use at least 10 characters.").max(72, "Use at most 72 characters."),
});
export type PasswordValues = z.infer<typeof passwordSchema>;
export const setPasswordSchema = passwordSchema.extend({ link: z.string().max(2000) });
