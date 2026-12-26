import { z } from "zod";
import { POST_KINDS } from "@/types";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .transform((value) => value || null);

export const scheduleDetailsSchema = z.object({
  team: optionalText(40),
  arrivalTime: z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a time.")]).transform((value) => value || null),
  dressCode: optionalText(200),
  note: optionalText(300),
});
export type ScheduleDetailsValues = z.input<typeof scheduleDetailsSchema>;
export const saveDetailsSchema = z.object({ serviceId: z.uuid(), details: scheduleDetailsSchema });

export const postSchema = z
  .object({
    kind: z.enum(POST_KINDS),
    name: z.string().trim().max(60, "Keep this under 60 characters."),
    classIds: z.array(z.uuid()).max(30),
    blockId: z.union([z.literal(""), z.uuid()]).transform((value) => value || null),
  })
  .refine((value) => value.kind !== "class" || value.classIds.length > 0, { path: ["classIds"], message: "Choose at least one class." })
  .refine((value) => value.kind === "class" || value.name, { path: ["name"], message: "Enter a name for this row." });
export type PostValues = z.input<typeof postSchema>;
export const savePostSchema = z.object({ serviceId: z.uuid(), postId: z.uuid().nullable(), post: postSchema });

export const postIdSchema = z.object({ postId: z.uuid() });
export const peopleSchema = z.object({ postId: z.uuid(), workerIds: z.array(z.uuid()).min(1, "Choose at least one person.").max(200, "Choose 200 people or fewer.") });
export const personSchema = z.object({ postId: z.uuid(), workerId: z.uuid() });

export const copySchema = z.object({ targetIds: z.array(z.uuid()).min(1, "Choose at least one service.").max(30, "Choose 30 services or fewer.") });
export const copyScheduleSchema = copySchema.extend({ serviceId: z.uuid() });
