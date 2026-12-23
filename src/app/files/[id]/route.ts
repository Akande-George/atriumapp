import { data } from "@/data";
import { getActor } from "@/features/session";
import { AppError } from "@/lib/errors";

/** The only way to reach an uploaded file. Permission is checked on every request. */
export async function GET(_request: Request, { params }: RouteContext<"/files/[id]">): Promise<Response> {
  const { id } = await params;
  const actor = await getActor();
  if (!actor) return new Response(null, { status: 404 });
  try {
    const { bytes, contentType } = await data.files.open(actor, id);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(bytes.length),
        // Kept briefly to save data on slow connections, and never by shared caches.
        "Cache-Control": "private, max-age=300",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof AppError) return new Response(null, { status: 404 });
    throw error;
  }
}
