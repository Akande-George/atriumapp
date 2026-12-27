import type { Metadata } from "next";
import { connection } from "next/server";
import { AutoRefresh } from "@/components/molecules/AutoRefresh";
import { ParentNotices } from "@/components/molecules/ParentNotices";
import { KioskHome } from "@/components/organisms/KioskHome";
import { PhoneFamily } from "@/components/organisms/PhoneFamily";
import { KioskTemplate } from "@/components/templates/KioskTemplate";
import { data } from "@/data";
import {
  forgetPhoneAction,
  phoneCollectAction,
  phoneCollectByPhoneAction,
  phoneRegisterForPickupAction,
  phoneFindChildrenAction,
  phoneRequestPickupAction,
  phoneSetFirstPinAction,
  phoneSignInAction,
} from "@/features/kiosk/phone-actions";
import { campusSlug } from "@/lib/campus-link";
import { todayIn } from "@/lib/dates";

export const metadata: Metadata = { title: "Sign in or collect", robots: { index: false } };

/** The kiosk on a parent's own phone, after scanning the code at the door. */
export default async function ScanPage() {
  await connection();
  const [visitor, saved] = await Promise.all([data.visits.getVisitor(), data.visits.getPass()]);
  // A phone that signed in at one campus and then scanned a code at another is at the other campus now.
  const pass = saved && (!visitor || visitor.campusId === saved.actor.campusId) ? saved : null;
  const family = pass ? await data.kiosk.family(pass.actor, pass.pass) : null;
  const actor = visitor ?? (family ? pass?.actor : null);
  if (!actor?.campusId) {
    return (
      <KioskTemplate>
        <h1 className="font-display text-5xl leading-none">Scan the code at the door</h1>
        <p className="mt-4 text-xl text-muted-foreground">
          Point your camera at the code on the screen. It changes often, so an old photo of it will not work. If you need help, ask someone at the
          desk.
        </p>
      </KioskTemplate>
    );
  }

  const [campus, services] = await Promise.all([data.campuses.get(actor, actor.campusId), visitor ? data.kiosk.openServices(visitor) : []]);
  const slug = campusSlug(campus.name);
  const { notices: items } = await data.announcements.publicNotices(slug);
  const notices = items.length > 0 ? <ParentNotices slug={slug} items={items} /> : null;
  const home = visitor ? (
    <KioskHome
      ownPhone
      services={services}
      findChildren={phoneFindChildrenAction}
      signIn={phoneSignInAction}
      todayDate={todayIn(campus.timezone)}
      collectByPhone={phoneCollectByPhoneAction}
      registerForPickup={phoneRegisterForPickupAction}
      requestPickup={phoneRequestPickupAction}
      setFirstPin={phoneSetFirstPinAction}
      notices={notices}
    />
  ) : null;
  return (
    <KioskTemplate campusText={campus.logoText}>
      <AutoRefresh seconds={30} />
      {family && pass ? (
        <PhoneFamily
          // Signing in another child goes back to the first view.
          key={`${pass.pass.pickupCodeId}-${pass.pass.code}-${family.children.length}`}
          code={pass.pass.code}
          items={family.children}
          pickupAsked={family.pickupAsked}
          collect={visitor ? phoneCollectAction : undefined}
          forget={forgetPhoneAction}
          notices={notices}
        >
          {home}
        </PhoneFamily>
      ) : (
        home
      )}
    </KioskTemplate>
  );
}
