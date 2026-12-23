import type { Metadata } from "next";
import { StaffList } from "@/components/organisms/StaffList";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { data } from "@/data";
import { inviteStaffAction, passwordLinkAction, setStaffStatusAction, updateStaffAction } from "@/features/organisation/actions";
import { requirePage } from "@/features/session";
import { ROLE_LABELS } from "@/lib/labels";
import { outranks } from "@/lib/permissions";
import { ROLES } from "@/types";

export const metadata: Metadata = { title: "Atrium Leaders" };

export default async function StaffPage() {
  const actor = await requirePage("staff.manage");
  const staff = await data.staff.list(actor);

  return (
    <ListPageTemplate
      title="Atrium Leaders"
      description={actor.campusId ? "People who can sign in to this campus." : "Choose a campus in the menu to invite someone."}
    >
      <StaffList
        staff={staff.map((item) => ({
          ...item,
          campusName: actor.campusId ? null : item.campusName,
        }))}
        roles={ROLES.filter((role) => outranks(actor, role)).map((role) => ({ value: role, label: ROLE_LABELS[role] }))}
        canInvite={actor.campusId !== null}
        invite={inviteStaffAction}
        update={updateStaffAction}
        setStatus={setStaffStatusAction}
        passwordLink={passwordLinkAction}
      />
    </ListPageTemplate>
  );
}
