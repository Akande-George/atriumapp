import { imageTypeOf } from "./image-type";

export const MAX_LESSON_FILE_BYTES = 4_000_000;

const PDF = [0x25, 0x50, 0x44, 0x46];
const ZIP = [0x50, 0x4b, 0x03, 0x04];
const OLD_OFFICE = [0xd0, 0xcf, 0x11, 0xe0];
const WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const SLIDES = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

/** How each kind of document must begin. Formats that can hold macros by design, such as .docm, are left out. */
const DOCUMENTS: Record<string, { start: number[]; contentType: string }> = {
  pdf: { start: PDF, contentType: "application/pdf" },
  docx: { start: ZIP, contentType: WORD },
  pptx: { start: ZIP, contentType: SLIDES },
  doc: { start: OLD_OFFICE, contentType: "application/msword" },
  ppt: { start: OLD_OFFICE, contentType: "application/vnd.ms-powerpoint" },
};

export const LESSON_FILE_ACCEPT = [...Object.keys(DOCUMENTS).map((ending) => `.${ending}`), "image/jpeg", "image/png", "image/webp"].join(",");

/** Checks the start of the file as well as its name. Null means it is not a kind we accept. */
export function lessonFileTypeOf(name: string, bytes: Uint8Array): string | null {
  const image = imageTypeOf(bytes);
  if (image) return image;
  const document = DOCUMENTS[name.split(".").at(-1)?.toLowerCase() ?? ""];
  return document?.start.every((byte, index) => bytes[index] === byte) ? document.contentType : null;
}
