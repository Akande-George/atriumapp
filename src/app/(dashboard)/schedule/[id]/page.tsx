import type { Metadata } from "next";
import Link from "next/link";
import { ScheduleView } from "@/components/organisms/ScheduleView";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { loadOrStop, requireCampusPage } from "@/features/session";
import { formatDate } from "@/lib/dates";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Duty schedule" };

export default async function SchedulePage({ params }: PageProps<"/schedule/[id]">) {
  const actor = await requireCampusPage("staffArea.view");
  const { id } = await params;
  const { service, details, rows } = await loadOrStop(data.schedules.get(actor, id));
  return (
    <DetailPageTemplate
      back={{ href: "/schedule", label: "Schedule" }}
      title="Duty schedule"
      summary={
        <p>
          {service.name}, {formatDate(service.date, "long")}, {service.startTime}
        </p>
      }
      action={
        <div className="flex flex-wrap gap-3">
          {service.status === "open" && can(actor, "schedules.manage") ? (
            <Button asChild>
              <Link href={`/schedule/${id}/edit`}>Change schedule</Link>
            </Button>
          ) : null}
          <Button asChild variant="outline">
            <a href={`/files/schedules/${id}`}>Download PDF</a>
          </Button>
        </div>
      }
    >
      <ScheduleView details={details} rows={rows} />
    </DetailPageTemplate>
  );
}
