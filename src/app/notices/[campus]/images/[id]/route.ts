import { data } from "@/data";
import { fileResponse } from "@/features/file-response";
import { AppError } from "@/lib/errors";

/** Pictures on the parents' page only. The picture stops working when its announcement is no longer shown. */
export async function GET(_request: Request, { params }: RouteContext<"/notices/[campus]/images/[id]">): Promise<Response> {
  const { campus, id } = await params;
  try {
    return fileResponse(await data.announcements.publicImage(campus, id));
  } catch (error) {
    if (error instanceof AppError) return new Response(null, { status: 404 });
    throw error;
  }
}
