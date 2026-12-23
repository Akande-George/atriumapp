import type { NextRequest } from "next/server";
import { z } from "zod";
import { data } from "@/data";
import { ClassReportsPdf } from "@/features/reports/pdf/ClassReportsPdf";
import { pdfResponse } from "@/features/reports/pdf/render";
import { getActor } from "@/features/session";
import { formatDate, todayIn } from "@/lib/dates";
import { serviceFileName } from "@/lib/report-text";

/** `?class=` picks one class. Without it, every written report of the service, one to a page. Each download is recorded. */
export async function GET(request: NextRequest, { params }: RouteContext<"/files/class-reports/[id]">): Promise<Response> {
  const actor = await getActor();
  if (!actor) return new Response(null, { status: 401 });
  const { id } = await params;
  const classId = z.uuid().nullable().safeParse(request.nextUrl.searchParams.get("class"));
  if (!classId.success) return new Response(null, { status: 404 });
  return pdfResponse(async () => {
    const sheets = await data.classReports.download(actor, id, classId.data);
    const [{ campusName, service, schoolClass, timezone }] = sheets;
    return {
      name: serviceFileName(classId.data ? `Class report ${schoolClass.name}` : "Class reports", campusName, service),
      document: ClassReportsPdf({ sheets, generatedOn: formatDate(todayIn(timezone)) }),
      canChange: true,
    };
  });
}
