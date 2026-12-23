import { z } from "zod";
import { isRealDate } from "@/lib/dates";

const required = (message: string, max: number) => z.string().trim().min(1, message).max(max, `Keep this under ${max} characters.`);
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .transform((value) => value || null);
const date = z.string().refine(isRealDate, "Enter a date.");

export const seriesSchema = z
  .object({
    title: required("Enter a title.", 100),
    season: optional(60),
    theme: optional(150),
    description: optional(2000),
    startDate: date,
    endDate: date,
    classIds: z.array(z.uuid()).min(1, "Choose at least one class.").max(20),
  })
  .refine((value) => value.endDate >= value.startDate, { path: ["endDate"], message: "This must be on or after the start date." });
export type SeriesValues = z.input<typeof seriesSchema>;

export const saveSeriesSchema = z.object({
  id: z.uuid().nullable(),
  series: seriesSchema,
  image: z.instanceof(File).nullable(),
  removeImage: z.boolean(),
});
export const recordIdSchema = z.object({ id: z.uuid() });
export const duplicateSchema = z.object({ id: z.uuid(), title: required("Enter a title.", 100), startDate: date });

export const lessonSchema = z.object({
  topic: required("Enter a topic.", 150),
  biblePassage: optional(150),
  memoryVerse: optional(500),
  aim: optional(1000),
  activity: optional(2000),
  materials: optional(1000),
  classId: z.union([z.literal(""), z.uuid()]).transform((value) => value || null),
  /** Asked only for a new lesson. */
  date: date.optional(),
});
export type LessonValues = z.input<typeof lessonSchema>;

export const createLessonSchema = z.object({ seriesId: z.uuid(), lesson: lessonSchema.extend({ date }) });
export const updateLessonSchema = z.object({ id: z.uuid(), lesson: lessonSchema });
export const lessonTeacherSchema = z.object({ id: z.uuid(), workerId: z.uuid().nullable() });
export const lessonTaughtSchema = z.object({ id: z.uuid(), taught: z.boolean() });
export const lessonMoveSchema = z.object({ id: z.uuid(), date, shiftLater: z.boolean() });
export const lessonFileSchema = z.object({ id: z.uuid(), file: z.instanceof(File, { message: "Choose a file." }) });
export const removeLessonFileSchema = z.object({ id: z.uuid(), fileId: z.uuid() });
