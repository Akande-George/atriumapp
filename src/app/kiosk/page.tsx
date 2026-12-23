import type { Metadata } from "next";
import { AutoRefresh } from "@/components/molecules/AutoRefresh";
import { KioskHome } from "@/components/organisms/KioskHome";
import { KioskTemplate } from "@/components/templates/KioskTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { signOutAction } from "@/features/auth/actions";
import { findChildrenAction, kioskSignInAction, requestPickupAction } from "@/features/kiosk/actions";
import { requireCampusPage } from "@/features/session";

export const metadata: Metadata = { title: "Sign in and sign out" };

export default async function KioskPage() {
  const actor = await requireCampusPage("kiosk.use");
  const [campus, services] = await Promise.all([data.campuses.get(actor, actor.campusId), data.kiosk.openServices(actor)]);
  return (
    <KioskTemplate
      campusText={campus.logoText}
      corner={
        <form action={signOutAction}>
          <Button type="submit" variant="ghost">
            Close kiosk
          </Button>
        </form>
      }
    >
      <AutoRefresh seconds={30} />
      <KioskHome services={services} findChildren={findChildrenAction} signIn={kioskSignInAction} requestPickup={requestPickupAction} />
    </KioskTemplate>
  );
}
