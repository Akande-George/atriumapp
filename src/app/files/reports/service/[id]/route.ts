import { data } from "@/data";
import { CampusReportPdf } from "@/features/reports/pdf/CampusReportPdf";
import { pdfResponse } from "@/features/reports/pdf/render";
import { getActor } from "@/features/session";
import { formatDate, todayIn } from "@/lib/dates";
import { serviceReportFileName } from "@/lib/report-text";

/** One submitted version of a campus report. The repository checks who is asking. */
export async function GET(_request: Request, { params }: RouteContext<"/files/reports/service/[id]">): Promise<Response> {
  const actor = await getActor();
  if (!actor) return new Response(null, { status: 401 });
  const { id } = await params;
  return pdfResponse(async () => {
    const { report, sharesDay, timezone } = await data.serviceReports.download(actor, id);
    return {
      name: serviceReportFileName(report.numbers, report.version, sharesDay),
      document: CampusReportPdf({
        report,
        submittedOn: todayIn(timezone, new Date(report.submittedAt)),
        generatedOn: formatDate(todayIn(timezone)),
      }),
    };
  });
}
