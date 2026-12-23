import "server-only";

/** Sends an uploaded file with headers that stop it running as a page. A name makes the browser download it. */
export function fileResponse({ bytes, contentType, name, canChange }: { bytes: Uint8Array; contentType: string; name?: string | null; canChange?: boolean }): Response {
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(bytes.length),
      // Kept briefly to save data on slow connections, and never by shared caches. Something that can change is always fetched again.
      "Cache-Control": canChange ? "private, no-store" : "private, max-age=300",
      // On a shared device, the next person's sign-in must not reuse the copy.
      Vary: "Cookie",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
      ...(name ? { "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}` } : {}),
    },
  });
}
