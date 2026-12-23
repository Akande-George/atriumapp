import type { Metadata } from "next";
import { PasswordForm } from "@/components/organisms/PasswordForm";
import { AuthTemplate } from "@/components/templates/AuthTemplate";
import { setPasswordAction } from "@/features/auth/actions";

export const metadata: Metadata = { title: "Choose a password" };

export default function WelcomePage() {
  return (
    <AuthTemplate title="Choose a password" description="You will use it with your email address to sign in. Do not share it.">
      <PasswordForm setPassword={setPasswordAction} />
    </AuthTemplate>
  );
}
