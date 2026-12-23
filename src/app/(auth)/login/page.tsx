import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/molecules/EmptyState";
import { LoginForm } from "@/components/organisms/LoginForm";
import { AuthTemplate } from "@/components/templates/AuthTemplate";
import { data } from "@/data";
import { signInAction } from "@/features/auth/actions";
import { getActor } from "@/features/session";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (!data.auth.isConfigured()) {
    return (
      <AuthTemplate title="Sign in" description="Atrium Leaders only.">
        <EmptyState title="Atrium is not connected yet" description="The Supabase settings are missing here. SETUP.md lists them." />
      </AuthTemplate>
    );
  }
  const actor = await getActor();
  if (actor) redirect(actor.role === "kiosk" ? "/kiosk" : "/dashboard");
  return (
    <AuthTemplate title="Sign in" description="For people who serve in the children's church.">
      <LoginForm signIn={signInAction} canReset={data.auth.canEmailLinks()} />
    </AuthTemplate>
  );
}
