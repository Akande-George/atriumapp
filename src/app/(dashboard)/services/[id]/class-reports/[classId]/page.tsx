import type { Metadata } from "next";
import { DetailList } from "@/components/molecules/DetailList";
import { PageSection } from "@/components/molecules/PageSection";
import { ClassReportForm } from "@/components/organisms/ClassReportForm";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { saveClassReportAction } from "@/features/class-reports/actions";
import { loadOrStop, requireCampusPage } from "@/features/session";
import { formatDate, todayIn } from "@/lib/dates";
import { countAndNames } from "@/lib/report-text";

export const metadata: Metadata = { title: "Class report" };

export default async function ClassReportPage({ params }: PageProps<"/services/[id]/class-reports/[classId]">) {
  const actor = await requireCampusPage("classReports.write");
  const { id, classId } = await params;
  const sheet = await loadOrStop(data.classReports.get(actor, id, classId));
  const { service, schoolClass, report, timezone } = sheet;
  return (
    <DetailPageTemplate
      back={{ href: `/services/${id}/class-reports`, label: "Class reports" }}
      title={schoolClass.name}
      summary={
        <p>
          Class report. {service.name}, {formatDate(service.date, "long")}, {service.startTime}
        </p>
      }
      action={
        report ? (
          <Button asChild variant="outline">
            <a href={`/files/class-reports/${id}?class=${classId}`}>Download PDF</a>
          </Button>
        ) : undefined
      }
    >
      <PageSection title="From the register" description="The app fills this in. To change it, change the register or the schedule.">
        <DetailList
          items={[
            { label: "Children present", value: countAndNames(sheet.present, sheet.presentNotNamed) },
            { label: "Children absent", value: countAndNames(sheet.absent) },
            ...(sheet.notMarked > 0 ? [{ label: "Not marked yet", value: String(sheet.notMarked) }] : []),
            { label: "First-timers", value: countAndNames(sheet.firstTimers) },
            { label: "Workers on duty", value: sheet.workers.join(", ") || "Nobody on the schedule" },
          ]}
        />
      </PageSection>
      <PageSection
        title="Your report"
        description={report ? `Last saved by ${report.savedByName} on ${formatDate(todayIn(timezone, new Date(report.savedAt)))}.` : "Write it before the service is closed."}
      >
        <ClassReportForm
          serviceId={id}
          classId={classId}
          initial={{
            lesson: report ? (report.lesson ?? "") : (sheet.plannedLesson ?? ""),
            response: report?.response ?? "",
            observations: report?.observations ?? "",
            challenges: report?.challenges ?? "",
            suggestions: report?.suggestions ?? "",
            itemsToReplace: report?.itemsToReplace ?? "",
          }}
          save={saveClassReportAction}
        />
      </PageSection>
    </DetailPageTemplate>
  );
}
