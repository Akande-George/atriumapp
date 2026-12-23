import { z } from "zod";
import { daysBetween, isRealDate } from "@/lib/dates";

const date = z.string().refine(isRealDate, "Enter a date.");
const inOrder = ({ from, to }: { from: string; to: string }) => to >= from && daysBetween(from, to) <= 366;
const ORDER_MESSAGE = { path: ["to"], message: "Choose a period of up to one year, with the last day after the first." };

export const REPORT_VIEWS = ["services", "children", "workers", "first-timers", "absentees"] as const;

export const periodSchema = z.object({ from: date, to: date }).refine(inOrder, ORDER_MESSAGE);
const optionalId = z.preprocess((value) => value || null, z.uuid().nullable());
export const reportFilterSchema = z.object({ from: date, to: date, blockId: optionalId, classId: optionalId }).refine(inOrder, ORDER_MESSAGE);
export const exportReportSchema = z.object({ filter: reportFilterSchema, view: z.enum(REPORT_VIEWS) });

const text = z
  .string()
  .trim()
  .max(1500, "Keep this under 1,500 characters.")
  .transform((value) => value || null);

export const reportTextsSchema = z.object({ highlights: text, challenges: text, needs: text, remarks: text });
export type ReportTextValues = z.input<typeof reportTextsSchema>;
export const serviceReportSchema = z.object({ serviceId: z.uuid(), texts: reportTextsSchema });

/** Longer, because it gathers the words of every campus. */
const longText = z
  .string()
  .trim()
  .max(6000, "Keep this under 6,000 characters.")
  .transform((value) => value || null);
export const overallTextsSchema = z.object({ openingNote: text, highlights: longText, challenges: longText, needs: longText });
export type OverallTextValues = z.input<typeof overallTextsSchema>;
export const overallReportSchema = z.object({ id: z.uuid(), texts: overallTextsSchema });
