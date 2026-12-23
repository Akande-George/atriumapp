import type { Metadata } from "next";
import { SettingsForm } from "@/components/organisms/SettingsForm";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { data } from "@/data";
import { updateSettingsAction } from "@/features/organisation/actions";
import { requireCampusPage } from "@/features/session";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const actor = await requireCampusPage("setup.manage");
  const { followUpAfterAbsences } = await data.campuses.getSettings(actor);
  return (
    <ListPageTemplate title="Settings">
      <SettingsForm key={actor.campusId} settings={{ followUpAfterAbsences }} save={updateSettingsAction} />
    </ListPageTemplate>
  );
}
