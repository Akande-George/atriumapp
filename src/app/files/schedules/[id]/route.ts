import { data } from "@/data";
import { pdfResponse } from "@/features/reports/pdf/render";
import { SchedulePdf } from "@/features/reports/pdf/SchedulePdf";
import { getActor } from "@/features/session";
import { formatDate, todayIn } from "@/lib/dates";
import { serviceFileName } from "@/lib/report-text";

/** The duty schedule of one service. The repository checks who is asking. */
export async function GET(_request: Request, { params }: RouteContext<"/files/schedules/[id]">): Promise<Response> {
  const actor = await getActor();
  if (!actor) return new Response(null, { status: 401 });
  const { id } = await params;
  return pdfResponse(async () => {
    const schedule = await data.schedules.get(actor, id);
    return {
      name: serviceFileName("Schedule", schedule.campusName, schedule.service),
      document: SchedulePdf({ schedule, generatedOn: formatDate(todayIn(schedule.timezone)) }),
      canChange: true,
    };
  });
}
