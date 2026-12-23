import { data } from "@/data";
import { OverallReportPdf } from "@/features/reports/pdf/OverallReportPdf";
import { pdfResponse } from "@/features/reports/pdf/render";
import { getActor } from "@/features/session";
import { formatDate, todayIn } from "@/lib/dates";
import { notFoundError } from "@/lib/errors";
import { overallReportFileName } from "@/lib/report-text";

/** A finished report for all campuses. The repository allows church admins only. */
export async function GET(_request: Request, { params }: RouteContext<"/files/reports/overall/[id]">): Promise<Response> {
  const actor = await getActor();
  if (!actor) return new Response(null, { status: 401 });
  const { id } = await params;
  return pdfResponse(async () => {
    const { report, numbers } = await data.overallReports.get(actor, id);
    if (!report.submittedAt) throw notFoundError();
    return {
      name: overallReportFileName(report.from, report.to, report.version),
      document: OverallReportPdf({
        report,
        numbers,
        submittedOn: todayIn("Africa/Lagos", new Date(report.submittedAt)),
        generatedOn: formatDate(todayIn("Africa/Lagos")),
      }),
    };
  });
}
