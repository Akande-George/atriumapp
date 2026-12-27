import type { Metadata } from "next";
import { AutoRefresh } from "@/components/molecules/AutoRefresh";
import { ParentNotices } from "@/components/molecules/ParentNotices";
import { ScanCard } from "@/components/molecules/ScanCard";
import { KioskHome } from "@/components/organisms/KioskHome";
import { KioskTemplate } from "@/components/templates/KioskTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { signOutAction } from "@/features/auth/actions";
import {
  collectByPhoneAction,
  findChildrenAction,
  kioskSignInAction,
  registerForPickupAction,
  requestPickupAction,
  setFirstPinAction,
} from "@/features/kiosk/actions";
import { scanAddress } from "@/features/kiosk/scan-address";
import { requireCampusPage } from "@/features/session";
import { campusSlug } from "@/lib/campus-link";
import { todayIn } from "@/lib/dates";

export const metadata: Metadata = { title: "Sign in and sign out" };

export default async function KioskPage() {
  const actor = await requireCampusPage("kiosk.use");
  const [campus, services] = await Promise.all([data.campuses.get(actor, actor.campusId), data.kiosk.openServices(actor)]);
  const slug = campusSlug(campus.name);
  const { notices: items } = await data.announcements.publicNotices(slug);
  const notices = items.length > 0 ? <ParentNotices slug={slug} items={items} /> : null;
  // Made again each time the page refreshes, so a photo of the code soon stops working.
  const address = services.length > 0 ? await scanAddress(await data.visits.createToken(actor)) : null;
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
      <KioskHome
        services={services}
        findChildren={findChildrenAction}
        signIn={kioskSignInAction}
        todayDate={todayIn(campus.timezone)}
        collectByPhone={collectByPhoneAction}
        registerForPickup={registerForPickupAction}
        requestPickup={requestPickupAction}
        setFirstPin={setFirstPinAction}
        notices={notices}
        side={address ? <ScanCard address={address} /> : null}
      >
        {notices}
      </KioskHome>
    </KioskTemplate>
  );
}
