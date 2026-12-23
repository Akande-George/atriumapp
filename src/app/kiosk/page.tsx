import type { Metadata } from "next";
import { KioskTemplate } from "@/components/templates/KioskTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { signOutAction } from "@/features/auth/actions";
import { requireCampusPage } from "@/features/session";

export const metadata: Metadata = { title: "Sign in and sign out" };

export default async function KioskPage() {
  const actor = await requireCampusPage("kiosk.use");
  const campus = await data.campuses.get(actor, actor.campusId);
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
      <h1 className="font-display text-6xl leading-none">Welcome</h1>
      <p className="mt-4 text-xl text-muted-foreground">Sign-in is not open right now. Please speak to someone at the desk.</p>
    </KioskTemplate>
  );
}
