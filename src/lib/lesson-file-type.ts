import { imageTypeOf, type ImageType } from "./image-type";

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

const IMAGES: Record<string, ImageType> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

export const LESSON_FILE_ACCEPT = [...Object.keys(DOCUMENTS), ...Object.keys(IMAGES)].map((ending) => `.${ending}`).join(",");

/** Checks that the start of the file agrees with the end of its name. Null means it is not a kind we accept. */
export function lessonFileTypeOf(name: string, bytes: Uint8Array): string | null {
  const ending = name.split(".").at(-1)?.toLowerCase() ?? "";
  const image = imageTypeOf(bytes);
  if (image) return IMAGES[ending] === image ? image : null;
  const document = Object.hasOwn(DOCUMENTS, ending) ? DOCUMENTS[ending] : null;
  return document?.start.every((byte, index) => bytes[index] === byte) ? document.contentType : null;
}
