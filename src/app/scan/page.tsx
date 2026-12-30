import type { Metadata } from "next";
import { connection } from "next/server";
import { AutoRefresh } from "@/components/molecules/AutoRefresh";
import { ParentNotices } from "@/components/molecules/ParentNotices";
import { PhoneHome } from "@/components/organisms/PhoneHome";
import { KioskTemplate } from "@/components/templates/KioskTemplate";
import { data } from "@/data";
import { phoneFindFamilyAction, phoneReceiveAction, phoneRegisterAction, phoneSignInAction } from "@/features/kiosk/phone-actions";
import { campusSlug } from "@/lib/campus-link";
import { todayIn } from "@/lib/dates";

export const metadata: Metadata = { title: "Sign in or receive children", robots: { index: false } };

/** On a parent's own phone, after scanning the code at the door. */
export default async function ScanPage() {
  await connection();
  const visitor = await data.visits.getVisitor();
  if (!visitor?.campusId) {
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

  const [campus, services] = await Promise.all([data.campuses.get(visitor, visitor.campusId), data.kiosk.openServices(visitor)]);
  const given = await data.visits.getPasses();
  const passes = (
    await Promise.all(
      given.map(async (pass) => {
        const family = await data.kiosk.family(visitor, pass);
        const here = family?.children.filter((child) => child.state === "signed_in") ?? [];
        return { code: pass.code, firstNames: here.map((child) => child.firstName), isAsked: family?.pickupAsked ?? false };
      }),
    )
  ).filter((pass) => pass.firstNames.length > 0);
  const slug = campusSlug(campus.name);
  const { notices } = await data.announcements.publicNotices(slug);
  return (
    <KioskTemplate campusText={campus.logoText}>
      <AutoRefresh seconds={30} />
      <PhoneHome
        services={services}
        today={todayIn(campus.timezone)}
        passes={passes}
        find={phoneFindFamilyAction}
        signIn={phoneSignInAction}
        receive={phoneReceiveAction}
        register={phoneRegisterAction}
        notices={notices.length > 0 ? <ParentNotices slug={slug} items={notices} /> : null}
      />
    </KioskTemplate>
  );
}
