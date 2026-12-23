import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ForgotPasswordForm } from "@/components/organisms/ForgotPasswordForm";
import { AuthTemplate } from "@/components/templates/AuthTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { requestPasswordLinkAction } from "@/features/auth/actions";

export const metadata: Metadata = { title: "Forgot your password?" };
export const dynamic = "force-dynamic";

export default function ForgotPasswordPage() {
  if (!data.auth.canEmailLinks()) redirect("/login");
  return (
    <AuthTemplate title="Forgot your password?" description="Enter the email address you sign in with. We will send you a link to choose a new password.">
      <div className="grid gap-4">
        <ForgotPasswordForm requestLink={requestPasswordLinkAction} />
        <Button asChild variant="ghost">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    </AuthTemplate>
  );
}
