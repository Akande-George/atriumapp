import { z } from "zod";

const text = z
  .string()
  .trim()
  .max(1500, "Keep this under 1,500 characters.")
  .transform((value) => value || null);

export const classReportTextsSchema = z.object({
  lesson: text,
  response: text,
  observations: text,
  challenges: text,
  suggestions: text,
  itemsToReplace: text,
});
export type ClassReportValues = z.input<typeof classReportTextsSchema>;
export const classReportSchema = z.object({ serviceId: z.uuid(), classId: z.uuid(), texts: classReportTextsSchema });
