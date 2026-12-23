import { z } from "zod";
import { isRealDate } from "@/lib/dates";

const optionalId = z.union([z.literal(""), z.uuid()]).transform((value) => value || null);

export const announcementSchema = z
  .object({
    title: z.string().trim().min(1, "Enter a title.").max(100, "Keep this under 100 characters."),
    message: z.string().trim().min(1, "Enter a message.").max(2000, "Keep this under 2,000 characters."),
    audience: z.enum(["workers", "block", "class", "parents"]),
    blockId: optionalId,
    classId: optionalId,
    /** Used only by church admins writing for more than one campus. Empty means all. */
    campusIds: z.array(z.uuid()).max(100),
    publishOn: z.string().refine(isRealDate, "Enter a date."),
    expiresOn: z.union([z.literal(""), z.string().refine(isRealDate, "Enter a date.")]).transform((value) => value || null),
    pinned: z.boolean(),
    isDraft: z.boolean(),
  })
  .refine((value) => value.audience !== "block" || value.blockId, { path: ["blockId"], message: "Choose a block." })
  .refine((value) => value.audience !== "class" || value.classId, { path: ["classId"], message: "Choose a class." })
  .refine((value) => !value.expiresOn || value.expiresOn >= value.publishOn, {
    path: ["expiresOn"],
    message: "This must be on or after the publish date.",
  });
export type AnnouncementValues = z.input<typeof announcementSchema>;

export const saveAnnouncementSchema = z.object({
  id: z.uuid().nullable(),
  announcement: announcementSchema,
  image: z.instanceof(File).nullable(),
  removeImage: z.boolean(),
});
export const announcementIdSchema = z.object({ id: z.uuid() });
