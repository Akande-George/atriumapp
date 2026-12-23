import type { Metadata } from "next";
import { StatusDot } from "@/components/atoms/StatusDot";
import { RecordTable } from "@/components/organisms/RecordTable";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { loadOrStop, requireCampusPage } from "@/features/session";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Class reports" };

export default async function ClassReportsPage({ params }: PageProps<"/services/[id]/class-reports">) {
  const actor = await requireCampusPage("classReports.write");
  const { id } = await params;
  const [service, classes] = await loadOrStop(Promise.all([data.services.get(actor, id), data.classReports.list(actor, id)]));
  const written = classes.filter((item) => item.savedByName).length;
  return (
    <DetailPageTemplate
      back={{ href: `/services/${id}`, label: service.name }}
      title="Class reports"
      summary={
        <p>
          {formatDate(service.date, "long")}, {service.startTime}. {written} of {classes.length} written.
        </p>
      }
      action={
        written > 0 ? (
          <Button asChild variant="outline">
            <a href={`/files/class-reports/${id}`}>Download all as PDF</a>
          </Button>
        ) : undefined
      }
    >
      <RecordTable
        titleLabel="Class"
        columns={[{ label: "Workers on duty" }, { label: "Children present", isNumber: true }]}
        rows={classes.map((item) => {
          const workers = item.workers.join(", ") || "Nobody on the schedule";
          return {
            key: item.classId,
            href: `/services/${id}/class-reports/${item.classId}`,
            title: item.name,
            cells: [workers, item.present],
            summary: `${item.present} present. ${workers}`,
            status: <StatusDot tone={item.savedByName ? "success" : "neutral"} label={item.savedByName ? "Written" : "Not written"} />,
            download: item.savedByName ? `/files/class-reports/${id}?class=${item.classId}` : undefined,
          };
        })}
      />
    </DetailPageTemplate>
  );
}
