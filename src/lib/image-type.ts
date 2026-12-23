export type ImageType = "image/jpeg" | "image/png" | "image/webp";

/** Reads the first bytes, because a file name or browser label can be wrong or faked. */
export function imageTypeOf(bytes: Uint8Array): ImageType | null {
  const startsWith = (values: number[], from = 0) => values.every((value, index) => bytes[from + index] === value);
  if (startsWith([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}
