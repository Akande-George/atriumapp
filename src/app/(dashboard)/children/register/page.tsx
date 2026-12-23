import type { Metadata } from "next";
import { ChildForm } from "@/components/organisms/ChildForm";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { data } from "@/data";
import { createChildAction, searchFamiliesAction } from "@/features/children/actions";
import { childFormOptions } from "@/features/children/form-options";
import { requireCampusPage } from "@/features/session";

export const metadata: Metadata = { title: "Register first-timer" };

export default async function RegisterPage() {
  const actor = await requireCampusPage("children.register");
  const campus = await data.campuses.get(actor, actor.campusId);
  return (
    <DetailPageTemplate
      back={{ href: "/children", label: "Children" }}
      title="Register first-timer"
      summary={<p className="text-muted-foreground">Just the basics. Someone can fill in the rest later.</p>}
    >
      <ChildForm mode="quick" {...(await childFormOptions(campus))} save={createChildAction} searchFamilies={searchFamiliesAction} />
    </DetailPageTemplate>
  );
}
