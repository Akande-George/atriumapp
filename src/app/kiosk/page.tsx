import type { Metadata } from "next";
import { AutoRefresh } from "@/components/molecules/AutoRefresh";
import { ScanCard } from "@/components/molecules/ScanCard";
import { KioskTemplate } from "@/components/templates/KioskTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { signOutAction } from "@/features/auth/actions";
import { scanAddress } from "@/features/kiosk/scan-address";
import { requireCampusPage } from "@/features/session";

export const metadata: Metadata = { title: "Sign in and sign out" };

/** Only the code to scan. Everything else happens on the parent's own phone, or at the desk. */
export default async function KioskPage() {
  const actor = await requireCampusPage("kiosk.use");
  const [campus, services] = await Promise.all([data.campuses.get(actor, actor.campusId), data.kiosk.openServices(actor)]);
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
      {address ? (
        <ScanCard address={address} />
      ) : (
        <>
          <h1 className="font-display text-6xl leading-none">Welcome</h1>
          <p className="mt-4 text-xl text-muted-foreground">Sign-in is not open right now. Please speak to someone at the desk.</p>
        </>
      )}
    </KioskTemplate>
  );
}
