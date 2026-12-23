import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageSection } from "@/components/molecules/PageSection";
import { ScheduleCopy } from "@/components/organisms/ScheduleCopy";
import { ScheduleDetailsForm } from "@/components/organisms/ScheduleDetailsForm";
import { SchedulePlanner } from "@/components/organisms/SchedulePlanner";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import {
  addPersonAction,
  copyScheduleAction,
  makeLeadAction,
  removePersonAction,
  removePostAction,
  savePostAction,
  saveScheduleDetailsAction,
} from "@/features/schedules/actions";
import { loadOrStop, requireCampusPage } from "@/features/session";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Change schedule" };

export default async function EditSchedulePage({ params }: PageProps<"/schedule/[id]/edit">) {
  const actor = await requireCampusPage("workers.manage");
  const { id } = await params;
  const { service, details, rows, workers, kinds, classes, blocks, others } = await loadOrStop(data.schedules.plan(actor, id));
  if (service.status === "closed") redirect(`/schedule/${id}`);
  const options = (items: { id: string; name: string }[]) => items.map((item) => ({ value: item.id, label: item.name }));
  return (
    <DetailPageTemplate
      back={{ href: `/schedule/${id}`, label: "Duty schedule" }}
      title="Change schedule"
      summary={
        <p>
          {service.name}, {formatDate(service.date, "long")}, {service.startTime}
        </p>
      }
      action={
        <Button asChild variant="outline">
          <a href={`/files/schedules/${id}`}>Download PDF</a>
        </Button>
      }
    >
      <SchedulePlanner
        serviceId={id}
        rows={rows}
        workers={workers}
        kinds={kinds}
        classes={options(classes)}
        blocks={options(blocks)}
        add={addPersonAction}
        remove={removePersonAction}
        makeLead={makeLeadAction}
        savePost={savePostAction}
        removePost={removePostAction}
        copy={
          <ScheduleCopy
            serviceId={id}
            services={others.map((item) => ({
              value: item.id,
              label: `${item.name}, ${formatDate(item.date, "long")}, ${item.startTime}`,
              people: item.people,
            }))}
            leavesReception={!kinds.includes("reception")}
            copy={copyScheduleAction}
          />
        }
      />
      <PageSection title="Details for the team">
        <ScheduleDetailsForm
          serviceId={id}
          initial={{
            team: details.team ?? "",
            arrivalTime: details.arrivalTime ?? "",
            dressCode: details.dressCode ?? "",
            note: details.note ?? "",
          }}
          save={saveScheduleDetailsAction}
        />
      </PageSection>
    </DetailPageTemplate>
  );
}
