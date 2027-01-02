import type { Metadata } from "next";
import { connection } from "next/server";
import { RegisterHome } from "@/components/organisms/RegisterHome";
import { KioskTemplate } from "@/components/templates/KioskTemplate";
import { data } from "@/data";
import { linkFindAction, linkRegisterAction } from "@/features/kiosk/link-actions";
import { todayIn } from "@/lib/dates";

export const metadata: Metadata = { title: "Register your children", robots: { index: false } };

/** Public, and open on any day. It never shows who is registered. */
export default async function RegisterPage({ params }: PageProps<"/register/[campus]">) {
  await connection();
  const { campus: slug } = await params;
  const visitor = await data.visits.getLinkVisitor(slug, null);
  if (!visitor?.campusId) {
    return (
      <KioskTemplate>
        <h1 className="font-display text-5xl leading-none">Registration is not open here</h1>
        <p className="mt-4 text-xl text-muted-foreground">Check the link, or ask someone at the church for a new one.</p>
      </KioskTemplate>
    );
  }
  const campus = await data.campuses.get(visitor, visitor.campusId);
  return (
    <KioskTemplate campusText={campus.logoText}>
      <RegisterHome today={todayIn(campus.timezone)} find={linkFindAction.bind(null, slug)} register={linkRegisterAction.bind(null, slug)} />
    </KioskTemplate>
  );
}
