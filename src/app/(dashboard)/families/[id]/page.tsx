import type { Metadata } from "next";
import Link from "next/link";
import { PageSection } from "@/components/molecules/PageSection";
import { FamilyPeople } from "@/components/organisms/FamilyPeople";
import { TransferFamily } from "@/components/organisms/TransferFamily";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { data } from "@/data";
import {
  removeGuardianAction,
  removePickupAction,
  saveGuardianAction,
  savePhotoAction,
  savePickupAction,
  transferFamilyAction,
} from "@/features/children/actions";
import { loadOrStop, requirePage } from "@/features/session";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Family" };

export default async function FamilyPage({ params }: PageProps<"/families/[id]">) {
  const actor = await requirePage("families.search");
  const { id } = await params;
  const family = await loadOrStop(data.families.get(actor, id));
  const canManage = can(actor, "children.manage");
  const campuses = can(actor, "families.transfer") ? await data.campuses.list(actor) : [];

  return (
    <DetailPageTemplate back={{ href: "/children", label: "Children" }} title={`${family.name} family`}>
      <PageSection title="Children">
        <ul className="divide-y rounded-xl border">
          {family.children.map((child) => (
            <li key={child.id}>
              <Link href={`/children/${child.id}`} className="flex min-h-12 items-center justify-between gap-4 px-4 py-2 hover:bg-accent">
                <span className="font-medium">{child.name}</span>
                <span className="text-sm text-muted-foreground">{child.className}</span>
              </Link>
            </li>
          ))}
        </ul>
      </PageSection>
      <FamilyPeople
        familyId={id}
        kind="parent"
        people={family.guardians}
        countryCode={family.countryCode}
        actions={canManage ? { save: saveGuardianAction, remove: removeGuardianAction } : undefined}
      />
      <FamilyPeople
        familyId={id}
        kind="pickup"
        people={family.pickups}
        countryCode={family.countryCode}
        actions={canManage ? { save: savePickupAction, remove: removePickupAction, savePhoto: savePhotoAction } : undefined}
      />
      {campuses.length > 0 ? (
        <PageSection title="Campus">
          <TransferFamily
            familyId={id}
            campuses={campuses
              .filter((campus) => campus.active && campus.setupComplete && campus.id !== family.campusId)
              .map((campus) => ({ value: campus.id, label: campus.name }))}
            transfer={transferFamilyAction}
          />
        </PageSection>
      ) : null}
    </DetailPageTemplate>
  );
}
