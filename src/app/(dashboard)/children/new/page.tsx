import type { Metadata } from "next";
import { ChildForm } from "@/components/organisms/ChildForm";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { data } from "@/data";
import { createChildAction, searchFamiliesAction } from "@/features/children/actions";
import { childFormOptions } from "@/features/children/form-options";
import { requireCampusPage } from "@/features/session";

export const metadata: Metadata = { title: "Add child" };

export default async function NewChildPage() {
  const actor = await requireCampusPage("children.manage");
  const campus = await data.campuses.get(actor, actor.campusId);
  return (
    <DetailPageTemplate back={{ href: "/children", label: "Children" }} title="Add child">
      <ChildForm mode="full" {...(await childFormOptions(campus))} save={createChildAction} searchFamilies={searchFamiliesAction} />
    </DetailPageTemplate>
  );
}
