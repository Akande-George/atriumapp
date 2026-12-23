import type { Metadata } from "next";
import Link from "next/link";
import { AgeBadge } from "@/components/atoms/AgeBadge";
import { ClassTag } from "@/components/atoms/ClassTag";
import { StatusDot } from "@/components/atoms/StatusDot";
import { DetailList } from "@/components/molecules/DetailList";
import { PageSection } from "@/components/molecules/PageSection";
import { AttendanceHistory } from "@/components/organisms/AttendanceHistory";
import { CareNotesPanel } from "@/components/organisms/CareNotesPanel";
import { ChildActions } from "@/components/organisms/ChildActions";
import { ConsentPanel } from "@/components/organisms/ConsentPanel";
import { FamilyPeople } from "@/components/organisms/FamilyPeople";
import { PhotoUpload } from "@/components/organisms/PhotoUpload";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import {
  changeClassAction,
  deleteChildAction,
  recordConsentAction,
  savePhotoAction,
  setChildStatusAction,
  viewCareNotesAction,
} from "@/features/children/actions";
import { loadOrStop, requirePage } from "@/features/session";
import { formatDate } from "@/lib/dates";
import { CHILD_STATUS_LABELS, GENDER_LABELS } from "@/lib/labels";
import { can } from "@/lib/permissions";

/** The child's name is left out of the title, because titles end up in browser history. */
export const metadata: Metadata = { title: "Child" };

export default async function ChildPage({ params }: PageProps<"/children/[id]">) {
  const actor = await requirePage("children.view");
  const { id } = await params;
  const child = await loadOrStop(data.children.get(actor, id));
  const [classes, attendance] = await Promise.all([data.classes.list(), data.attendance.history(actor, id)]);
  const canManage = can(actor, "children.manage");
  const photoAllowed = child.consents.some((item) => item.kind === "photo" && item.granted);

  return (
    <DetailPageTemplate
      back={{ href: "/children", label: "Children" }}
      title={child.name}
      media={
        <PhotoUpload
          target="child"
          id={child.id}
          initials={child.initials}
          photoFileId={child.photoFileId}
          label={child.name}
          save={canManage && photoAllowed ? savePhotoAction : undefined}
        />
      }
      summary={
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <ClassTag name={child.className} group={child.classGroup} className="text-sm" />
          <AgeBadge years={child.ageYears} className="text-sm" />
          <StatusDot tone={child.status === "active" ? "success" : "neutral"} label={CHILD_STATUS_LABELS[child.status]} />
          {child.missing.length > 0 ? <StatusDot tone="warning" label={`Still needed: ${child.missing.join(", ")}`} /> : null}
        </div>
      }
      action={
        canManage ? (
          <Button asChild>
            {/* Opening this page is recorded, so it must not load before someone taps it. */}
            <Link href={`/children/${child.id}/edit`} prefetch={false}>
              Edit details
            </Link>
          </Button>
        ) : undefined
      }
    >
      <PageSection title="Care notes">
        <CareNotesPanel
          childId={child.id}
          hasAlert={child.hasCareAlert}
          countryCode={child.countryCode}
          pickupWarningOnly={actor.role === "desk"}
          view={viewCareNotesAction}
        />
      </PageSection>

      <PageSection title="Details">
        <DetailList
          items={[
            { label: "Full name", value: [child.firstName, child.otherName, child.lastName].filter(Boolean).join(" ") },
            { label: "Preferred name", value: child.preferredName },
            { label: "Gender", value: child.gender && GENDER_LABELS[child.gender] },
            { label: "Date of birth", value: formatDate(child.dateOfBirth) },
            { label: "Home address", value: child.homeAddress },
            { label: "School", value: child.school },
            { label: "Date joined", value: formatDate(child.dateJoined) },
            ...(child.classOverrideReason ? [{ label: "Reason for this class", value: child.classOverrideReason }] : []),
            ...(child.suggestedClass ? [{ label: "Class for their age", value: child.suggestedClass.name }] : []),
          ]}
        />
      </PageSection>

      <FamilyPeople familyId={child.familyId} kind="parent" people={child.guardians} countryCode={child.countryCode} />
      <FamilyPeople familyId={child.familyId} kind="pickup" people={child.pickups} countryCode={child.countryCode} />
      {can(actor, "families.search") ? (
        <Button asChild variant="outline" className="w-fit">
          <Link href={`/families/${child.familyId}`}>Open family page</Link>
        </Button>
      ) : null}

      {child.siblings.length > 0 ? (
        <PageSection title="Brothers and sisters">
          <ul className="divide-y rounded-xl border">
            {child.siblings.map((sibling) => (
              <li key={sibling.id}>
                <Link href={`/children/${sibling.id}`} className="flex min-h-12 items-center justify-between gap-4 px-4 py-2 hover:bg-accent">
                  <span className="font-medium">{sibling.name}</span>
                  <span className="text-sm text-muted-foreground">{sibling.className}</span>
                </Link>
              </li>
            ))}
          </ul>
        </PageSection>
      ) : null}

      <PageSection title="Attendance">
        <AttendanceHistory
          percentage={attendance.percentage}
          entries={attendance.entries.map((entry) => ({ ...entry, detail: `${entry.serviceName}, ${entry.className}` }))}
        />
      </PageSection>

      <PageSection title="Consent">
        <ConsentPanel childId={child.id} consents={child.consents} record={canManage ? recordConsentAction : undefined} />
      </PageSection>

      <PageSection title="Class history">
        <ol className="divide-y rounded-xl border">
          {child.classHistory.map((entry) => (
            <li key={`${entry.className}-${entry.fromDate}`} className="px-4 py-3">
              <p className="font-medium">{entry.className}</p>
              <p className="text-sm text-muted-foreground">
                {formatDate(entry.fromDate)} to {entry.toDate ? formatDate(entry.toDate) : "now"}. {entry.reason}.
              </p>
            </li>
          ))}
        </ol>
      </PageSection>

      {canManage ? (
        <PageSection title="Manage this record">
          <ChildActions
            childId={child.id}
            name={child.name}
            status={child.status}
            classes={classes.filter((item) => item.id !== child.classId).map((item) => ({ value: item.id, label: item.name }))}
            changeClass={changeClassAction}
            setStatus={setChildStatusAction}
            deleteChild={can(actor, "children.delete") ? deleteChildAction : undefined}
          />
        </PageSection>
      ) : null}
    </DetailPageTemplate>
  );
}
