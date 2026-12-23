import type { Metadata } from "next";
import Link from "next/link";
import { StatusDot } from "@/components/atoms/StatusDot";
import { EmptyState } from "@/components/molecules/EmptyState";
import { PageSection } from "@/components/molecules/PageSection";
import { ServiceReportForm } from "@/components/organisms/ServiceReportForm";
import { ServiceReportView } from "@/components/organisms/ServiceReportView";
import { ShareReport } from "@/components/organisms/ShareReport";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { saveServiceReportAction, submitServiceReportAction } from "@/features/reports/actions";
import { loadOrStop, requireCampusPage } from "@/features/session";
import { formatDate, todayIn } from "@/lib/dates";
import { can } from "@/lib/permissions";
import { serviceReportFileName, serviceShareMessage, versionLabel } from "@/lib/report-text";

export const metadata: Metadata = { title: "Service report" };

/** `?edit=1` opens the form to correct a submitted report. */
export default async function ServiceReportPage({ params, searchParams }: PageProps<"/services/[id]/report">) {
  const actor = await requireCampusPage("reports.view");
  const [{ id }, { edit }, campus] = await Promise.all([params, searchParams, data.campuses.get(actor, actor.campusId)]);
  const { service, live, draft, submitted, sharesDay } = await loadOrStop(data.serviceReports.forService(actor, id));
  const [current, ...older] = submitted;
  const canWrite = can(actor, "reports.submit");
  // Someone who can only look sees the last submitted report, never an unfinished one.
  const isWriting = canWrite && (draft !== null || !current || edit === "1");
  const words = draft ?? current;
  const label = (report: (typeof submitted)[number]) => versionLabel(report.version, todayIn(campus.timezone, new Date(report.submittedAt)));

  return (
    <DetailPageTemplate
      back={{ href: `/services/${id}`, label: service.name }}
      title="Service report"
      summary={
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            {service.name}, {formatDate(service.date, "long")}
          </span>
          {service.status === "closed" ? (
            <StatusDot
              tone={isWriting || !current ? "warning" : "success"}
              label={isWriting ? (draft ? "Draft" : current ? "Correcting" : "Not started") : current ? label(current) : "Not submitted yet"}
            />
          ) : null}
        </p>
      }
      action={
        <div className="flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <Link href={`/services/${id}/class-reports`}>Class reports</Link>
          </Button>
          {current && canWrite && !isWriting ? (
            <Button asChild variant="outline">
              <Link href={`/services/${id}/report?edit=1`}>Correct this report</Link>
            </Button>
          ) : null}
        </div>
      }
    >
      {service.status === "open" ? (
        <EmptyState
          title="This service is still open"
          description="Close the service first. Then the app fills in the numbers for you."
          action={
            <Button asChild>
              <Link href={`/services/${id}`}>Go to the service</Link>
            </Button>
          }
        />
      ) : isWriting ? (
        <>
          {draft ? <p className="text-muted-foreground">Prepared by {draft.preparedByName}.</p> : null}
          <ServiceReportView numbers={live} />
          <PageSection title="Remarks">
            <ServiceReportForm
              serviceId={id}
              isCorrection={current !== undefined}
              initial={{
                highlights: words?.highlights ?? "",
                challenges: words?.challenges ?? "",
                needs: words?.needs ?? "",
                remarks: words?.remarks ?? "",
              }}
              saveDraft={saveServiceReportAction}
              submit={submitServiceReportAction}
            />
          </PageSection>
        </>
      ) : !current ? (
        <EmptyState title="This report is not ready yet" description="It shows here after the HOD or an admin submits it." />
      ) : (
        <>
          <ShareReport
            pdfUrl={`/files/reports/service/${current.id}`}
            fileName={serviceReportFileName(current.numbers, current.version, sharesDay)}
            message={serviceShareMessage(current.numbers)}
          />
          <p className="text-muted-foreground">
            Prepared by {current.preparedByName}. Submitted by {current.submittedByName}.
          </p>
          <ServiceReportView numbers={current.numbers} texts={current} />
        </>
      )}
      {(isWriting ? submitted : older).length > 0 ? (
        <PageSection title="Submitted versions" description="These are fixed copies.">
          <ul className="divide-y rounded-xl border">
            {(isWriting ? submitted : older).map((report) => (
              <li key={report.id} className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-4 py-2">
                <span>
                  Version {report.version}, {label(report).toLowerCase()}
                </span>
                <Button asChild variant="outline">
                  <a href={`/files/reports/service/${report.id}`} aria-label={`Download version ${report.version}`}>
                    Download PDF
                  </a>
                </Button>
              </li>
            ))}
          </ul>
        </PageSection>
      ) : null}
    </DetailPageTemplate>
  );
}
