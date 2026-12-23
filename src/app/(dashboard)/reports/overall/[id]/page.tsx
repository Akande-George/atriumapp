import type { Metadata } from "next";
import { StatusDot } from "@/components/atoms/StatusDot";
import { PageSection } from "@/components/molecules/PageSection";
import { OverallReportForm } from "@/components/organisms/OverallReportForm";
import { OverallReportView } from "@/components/organisms/OverallReportView";
import { ShareReport } from "@/components/organisms/ShareReport";
import { StartReport } from "@/components/organisms/StartReport";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { data } from "@/data";
import { finishOverallReportAction, saveOverallReportAction, startOverallReportAction } from "@/features/reports/actions";
import { loadOrStop, requirePage } from "@/features/session";
import { todayIn } from "@/lib/dates";
import { overallReportFileName, overallShareMessage, periodLabel, versionLabel } from "@/lib/report-text";

export const metadata: Metadata = { title: "Overall report" };

export default async function OverallReportPage({ params }: PageProps<"/reports/overall/[id]">) {
  const actor = await requirePage("reports.overall");
  const { id } = await params;
  const { report, numbers, suggested } = await loadOrStop(data.overallReports.get(actor, id));
  const { from, to, version, submittedAt, preparedByName } = report;
  return (
    <DetailPageTemplate
      back={{ href: `/reports/overall?from=${from}&to=${to}`, label: "Overall reports" }}
      title="All campuses"
      summary={
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>{periodLabel(from, to)}</span>
          <StatusDot
            tone={submittedAt ? "success" : "warning"}
            label={submittedAt ? versionLabel(version, todayIn("Africa/Lagos", new Date(submittedAt))) : "Draft"}
          />
          <span className="text-muted-foreground">Prepared by {preparedByName}</span>
        </p>
      }
    >
      {submittedAt ? (
        <>
          <ShareReport pdfUrl={`/files/reports/overall/${id}`} fileName={overallReportFileName(from, to, version)} message={overallShareMessage(numbers)} />
          <OverallReportView numbers={numbers} texts={report} />
          <PageSection title="Correct this report" description="This starts a new version with today's numbers. This one is kept.">
            <StartReport from={from} to={to} label="Start a correction" start={startOverallReportAction} />
          </PageSection>
        </>
      ) : (
        <>
          <PageSection title="Summary">
            <OverallReportForm
              reportId={id}
              initial={{
                openingNote: report.openingNote ?? "",
                highlights: report.highlights ?? "",
                challenges: report.challenges ?? "",
                needs: report.needs ?? "",
              }}
              suggested={{
                highlights: suggested.highlights ?? "",
                challenges: suggested.challenges ?? "",
                needs: suggested.needs ?? "",
              }}
              save={saveOverallReportAction}
              finish={finishOverallReportAction}
            />
          </PageSection>
          <OverallReportView numbers={numbers} />
        </>
      )}
    </DetailPageTemplate>
  );
}
