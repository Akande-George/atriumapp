import type { Metadata } from "next";
import Link from "next/link";
import { StatusDot } from "@/components/atoms/StatusDot";
import { ContactButtons } from "@/components/molecules/ContactButtons";
import { DetailList } from "@/components/molecules/DetailList";
import { PageSection } from "@/components/molecules/PageSection";
import { AttendanceHistory } from "@/components/organisms/AttendanceHistory";
import { PhotoUpload } from "@/components/organisms/PhotoUpload";
import { WorkerStatus } from "@/components/organisms/WorkerStatus";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { loadOrStop, requireCampusPage } from "@/features/session";
import { saveWorkerPhotoAction, setWorkerStatusAction } from "@/features/workers/actions";
import { formatDate, MONTH_NAMES } from "@/lib/dates";
import { can } from "@/lib/permissions";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Worker" };

export default async function WorkerPage({ params }: PageProps<"/workers/[id]">) {
  const actor = await requireCampusPage("workers.view");
  const canManage = can(actor, "workers.manage");
  const { id } = await params;
  const worker = await loadOrStop(data.workers.get(actor, id));
  const { birthDay, birthMonth, birthYear, history } = worker;

  return (
    <DetailPageTemplate
      back={{ href: "/workers", label: "Workers" }}
      title={worker.fullName}
      media={
        <PhotoUpload
          target="worker"
          id={id}
          initials={worker.initials}
          photoFileId={worker.photoFileId}
          label={worker.fullName}
          save={canManage ? saveWorkerPhotoAction : undefined}
        />
      }
      summary={
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span>{worker.roleTitle}</span>
          <StatusDot tone={worker.status === "active" ? "success" : "neutral"} label={worker.status === "active" ? "Active" : "Inactive"} />
        </div>
      }
      action={
        canManage ? (
          <Button asChild>
            <Link href={`/workers/${id}/edit`}>Edit details</Link>
          </Button>
        ) : undefined
      }
    >
      <PageSection title="Details">
        <DetailList
          items={[
            { label: "Phone", value: formatPhone(worker.phone, worker.countryCode) },
            { label: "Email", value: worker.email },
            {
              label: "Birthday",
              value: birthDay && birthMonth ? [birthDay, MONTH_NAMES[birthMonth - 1], birthYear].filter(Boolean).join(" ") : null,
            },
            { label: "Date joined", value: formatDate(worker.dateJoined) },
            { label: "Sign-in account", value: worker.staffId ? "Linked" : "None" },
          ]}
        />
        <ContactButtons name={worker.fullName} phone={worker.phone} whatsapp={worker.phone} message="Hello from children's church" />
      </PageSection>
      <PageSection title="Attendance">
        <AttendanceHistory
          percentage={history.percentage}
          entries={history.entries.map((entry) => ({
            ...entry,
            detail: [entry.serviceName, entry.place, entry.arrivalTime && `arrived ${entry.arrivalTime}`].filter(Boolean).join(", "),
          }))}
        />
      </PageSection>
      {canManage && (
        <PageSection title="Manage this record">
          <WorkerStatus workerId={id} status={worker.status} setStatus={setWorkerStatusAction} />
        </PageSection>
      )}
    </DetailPageTemplate>
  );
}
