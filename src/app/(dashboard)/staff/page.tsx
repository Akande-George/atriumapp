import type { Metadata } from "next";
import { StaffList } from "@/components/organisms/StaffList";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { data } from "@/data";
import { inviteStaffAction, setStaffStatusAction, updateStaffAction } from "@/features/organisation/actions";
import { requirePage } from "@/features/session";
import { ROLE_LABELS } from "@/lib/labels";
import { ROLES } from "@/types";

export const metadata: Metadata = { title: "Staff" };

export default async function StaffPage() {
  const actor = await requirePage("staff.manage");
  const [staff, classes, layout] = await Promise.all([
    data.staff.list(actor),
    data.classes.list(),
    actor.campusId ? data.setup.getLayout(actor) : null,
  ]);
  const blocks = layout?.blocks ?? [];
  const names = new Map([...blocks, ...classes].map(({ id, name }) => [id, name]));
  const offered = ROLES.filter((role) => role !== "church_admin" && (role !== "campus_admin" || actor.role === "church_admin"));

  return (
    <ListPageTemplate
      title="Staff"
      description={actor.campusId ? "People who can sign in to this campus." : "Choose a campus in the menu to invite someone."}
    >
      <StaffList
        staff={staff.map((item) => ({
          ...item,
          // With one block, the block name adds nothing.
          scope: [...(blocks.length > 1 ? item.blockIds : []), ...item.classIds].map((id) => names.get(id)).filter(Boolean).join(", "),
          campusName: actor.campusId ? null : item.campusName,
        }))}
        roles={offered.map((role) => ({ value: role, label: ROLE_LABELS[role] }))}
        blocks={blocks.map(({ id, name }) => ({ value: id, label: name }))}
        classes={classes.map(({ id, name }) => ({ value: id, label: name }))}
        canInvite={actor.campusId !== null}
        invite={inviteStaffAction}
        update={updateStaffAction}
        setStatus={setStaffStatusAction}
      />
    </ListPageTemplate>
  );
}
