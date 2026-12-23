import type { Metadata } from "next";
import { ChildForm } from "@/components/organisms/ChildForm";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { data } from "@/data";
import { saveChildEditAction, searchFamiliesAction } from "@/features/children/actions";
import { childFormOptions } from "@/features/children/form-options";
import { loadOrStop, requirePage } from "@/features/session";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Edit child" };

export default async function EditChildPage({ params }: PageProps<"/children/[id]/edit">) {
  const actor = await requirePage("children.manage");
  const { id } = await params;
  const child = await loadOrStop(data.children.get(actor, id));
  // The form shows the care notes, so opening it is recorded like any other view.
  const care = await loadOrStop(data.children.viewCareNotes(actor, id));
  const campus = await data.campuses.get(actor, child.campusId);

  return (
    <DetailPageTemplate back={{ href: `/children/${id}`, label: child.name }} title="Edit details">
      <ChildForm
        mode="edit"
        {...(await childFormOptions(campus))}
        save={saveChildEditAction.bind(null, id)}
        searchFamilies={searchFamiliesAction}
        initial={{
          firstName: child.firstName,
          lastName: child.lastName,
          otherName: child.otherName,
          preferredName: child.preferredName,
          gender: child.gender ?? "",
          dateOfBirth: child.dateOfBirth,
          homeAddress: child.homeAddress,
          school: child.school,
          dateJoined: child.dateJoined,
          ...care,
          emergencyContactPhone: care.emergencyContactPhone && formatPhone(care.emergencyContactPhone, campus.phoneCountryCode),
          // These have their own controls on the child's page. The server ignores them here.
          familyId: child.familyId,
          dataConsent: true,
          consentGivenBy: "Unchanged",
        }}
      />
    </DetailPageTemplate>
  );
}
