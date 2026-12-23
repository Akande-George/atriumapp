import "server-only";
import type { DocumentProps } from "@react-pdf/renderer";
import { renderToBuffer } from "@react-pdf/renderer";
import type { ReactElement } from "react";
import { fileResponse } from "@/features/file-response";
import { AppError } from "@/lib/errors";
import { prepareFonts } from "./fonts";

/** Makes the PDF on the server and sends it as a download. Problems we expect become a plain 404. */
export async function pdfResponse(build: () => Promise<{ document: ReactElement<DocumentProps>; name: string; canChange?: boolean }>): Promise<Response> {
  try {
    const { document, name, canChange } = await build();
    await prepareFonts();
    return fileResponse({ bytes: await renderToBuffer(document), contentType: "application/pdf", name, canChange });
  } catch (error) {
    if (error instanceof AppError) return new Response(null, { status: 404 });
    throw error;
  }
}
