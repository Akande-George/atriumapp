import { z } from "zod";
import { isRealDate } from "@/lib/dates";

const status = z.enum(["present", "absent", "excused"]);

export const serviceSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(60, "Keep this under 60 characters."),
  date: z.string().refine(isRealDate, "Enter a date."),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a start time."),
});
export type ServiceValues = z.input<typeof serviceSchema>;
export const serviceUpdateSchema = serviceSchema.extend({ id: z.uuid() });
export const serviceIdSchema = z.object({ id: z.uuid() });
export const deleteServiceSchema = z.object({ id: z.uuid(), typedName: z.string().trim().min(1, "Type the name to confirm.").max(60) });

export const markSchema = z.object({ serviceId: z.uuid(), childId: z.uuid(), status: status.nullable() });
export const correctionSchema = z.object({
  serviceId: z.uuid(),
  childId: z.uuid(),
  status,
  reason: z.string().trim().min(1, "Give a reason.").max(200, "Keep this under 200 characters."),
});

export const checkInIdSchema = z.object({ checkInId: z.uuid() });
export const enterCodeSchema = z.object({ serviceId: z.uuid(), code: z.string().regex(/^\d{4}$/, "Enter the 4 numbers of the code.") });
export const releaseSchema = z.object({
  items: z
    .array(z.object({ checkInId: z.uuid(), collectorId: z.uuid("Choose who is collecting.").nullable(), identityChecked: z.boolean() }))
    .min(1, "Choose at least one child.")
    .max(500),
});
export const goneHomeSchema = z.object({
  checkInIds: z.array(z.uuid()).min(1, "Choose at least one child.").max(500),
  reason: z.string().trim().min(1, "Give a reason.").max(200, "Keep this under 200 characters."),
  haveLeft: z.literal(true, "Check that the children have left first."),
});
export const manualReleaseSchema = z
  .object({
    checkInId: z.uuid(),
    collectorId: z.uuid("Choose who is collecting.").nullable(),
    otherName: z.string().trim().max(80),
    identityChecked: z.literal(true, "Check who this person is first."),
    reason: z.string().trim().min(1, "Give a reason.").max(200, "Keep this under 200 characters."),
  })
  .refine((value) => value.collectorId || value.otherName, { path: ["otherName"], message: "Say who is collecting." });
