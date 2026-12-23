import { data } from "@/data";
import { fileResponse } from "@/features/file-response";
import { getActor } from "@/features/session";
import { AppError } from "@/lib/errors";

/** The only way to reach an uploaded file. Permission is checked on every request. */
export async function GET(_request: Request, { params }: RouteContext<"/files/[id]">): Promise<Response> {
  const { id } = await params;
  const actor = await getActor();
  if (!actor) return new Response(null, { status: 404 });
  try {
    return fileResponse(await data.files.open(actor, id));
  } catch (error) {
    if (error instanceof AppError) return new Response(null, { status: 404 });
    throw error;
  }
}
