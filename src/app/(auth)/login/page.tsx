import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/molecules/EmptyState";
import { DemoLogin } from "@/components/organisms/DemoLogin";
import { AuthTemplate } from "@/components/templates/AuthTemplate";
import { data } from "@/data";
import { signInAction } from "@/features/auth/actions";
import { getActor } from "@/features/session";
import { ROLE_LABELS } from "@/lib/labels";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (!data.auth.isAvailable()) {
    return (
      <AuthTemplate title="Sign in" description="Staff only.">
        <EmptyState title="Sign-in is not available" description="Demo login is turned off here. Ask the person who runs this app." />
      </AuthTemplate>
    );
  }
  const actor = await getActor();
  if (actor) redirect(actor.role === "kiosk" ? "/kiosk" : "/dashboard");

  const [campuses, accounts] = await Promise.all([data.campuses.listPublic(), data.auth.listDemoAccounts()]);
  return (
    <AuthTemplate title="Sign in" description="This is a demo. Pick a campus and a role. Everything here is made up.">
      <DemoLogin
        campuses={campuses}
        accounts={accounts.map(({ staffId, campusId, role, scope }) => ({ staffId, campusId, scope, roleLabel: ROLE_LABELS[role] }))}
        signIn={signInAction}
      />
    </AuthTemplate>
  );
}
