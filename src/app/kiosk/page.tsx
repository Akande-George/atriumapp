import type { Metadata } from "next";
import { AutoRefresh } from "@/components/molecules/AutoRefresh";
import { NoticeCard } from "@/components/molecules/NoticeCard";
import { KioskHome } from "@/components/organisms/KioskHome";
import { KioskTemplate } from "@/components/templates/KioskTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { signOutAction } from "@/features/auth/actions";
import { findChildrenAction, kioskSignInAction, requestPickupAction } from "@/features/kiosk/actions";
import { requireCampusPage } from "@/features/session";
import { campusSlug } from "@/lib/campus-link";

export const metadata: Metadata = { title: "Sign in and sign out" };

export default async function KioskPage() {
  const actor = await requireCampusPage("kiosk.use");
  const [campus, services] = await Promise.all([data.campuses.get(actor, actor.campusId), data.kiosk.openServices(actor)]);
  const slug = campusSlug(campus.name);
  const { notices } = await data.announcements.publicNotices(slug);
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
      <KioskHome services={services} findChildren={findChildrenAction} signIn={kioskSignInAction} requestPickup={requestPickupAction}>
        {notices.length > 0 ? (
          <section aria-labelledby="kiosk-notices" className="grid grid-cols-1 gap-3">
            <h2 id="kiosk-notices" className="text-lg font-semibold">
              Notices
            </h2>
            {notices.map((item) => (
              <NoticeCard
                key={item.id}
                title={item.title}
                message={item.message}
                pinned={item.pinned}
                imageUrl={item.imageFileId ? `/notices/${slug}/images/${item.imageFileId}` : undefined}
              />
            ))}
          </section>
        ) : null}
      </KioskHome>
    </KioskTemplate>
  );
}
