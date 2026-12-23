import type { Metadata } from "next";
import { EmptyState } from "@/components/molecules/EmptyState";
import { DeskSignIn } from "@/components/organisms/DeskSignIn";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { data } from "@/data";
import { searchFamiliesAction } from "@/features/children/actions";
import { deskSignInAction, signInOptionsAction } from "@/features/kiosk/actions";
import { requireCampusPage } from "@/features/session";

export const metadata: Metadata = { title: "Sign in children" };

export default async function SignInPage() {
  const actor = await requireCampusPage("signin.assist");
  const [campus, open] = await Promise.all([data.campuses.get(actor, actor.campusId), data.signIns.openServices(actor)]);
  const services = open.filter((service) => service.canSignIn);
  return (
    <ListPageTemplate title="Sign in children" description="Help a parent who cannot use the kiosk.">
      {services.length === 0 ? (
        <EmptyState title="No service is open today" description="A coordinator or admin opens one under Services." />
      ) : (
        <DeskSignIn
          services={services}
          countryCode={campus.phoneCountryCode}
          searchFamilies={searchFamiliesAction}
          loadOptions={signInOptionsAction}
          signIn={deskSignInAction}
        />
      )}
    </ListPageTemplate>
  );
}
