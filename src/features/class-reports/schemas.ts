import { z } from "zod";
import { phoneSchema } from "@/features/kiosk/schemas";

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
/** From the link for workers. The signed link says which service. */
export const linkReportSchema = phoneSchema.extend({ workerId: z.uuid(), classId: z.uuid(), texts: classReportTextsSchema });
