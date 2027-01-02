import { z } from "zod";
import { isRealDate } from "@/lib/dates";

const optionalNumber = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : Number(value)))
    .refine((value) => value === null || (Number.isInteger(value) && value >= min && value <= max), message);
const pad = (value: number) => String(value).padStart(2, "0");

export const workerSchema = z
  .object({
    fullName: z.string().trim().min(1, "Enter a name.").max(80, "Keep this under 80 characters."),
    roleTitle: z.string().trim().min(1, "Enter a role, for example Teacher.").max(60, "Keep this under 60 characters."),
    phone: z.string().trim().min(1, "Enter a phone number.").max(30, "Enter a valid phone number."),
    email: z.union([z.literal(""), z.email("Enter a valid email address.")]).transform((value) => value || null),
    birthDay: optionalNumber(1, 31, "Enter a day from 1 to 31."),
    birthMonth: optionalNumber(1, 12, "Choose a month."),
    birthYear: optionalNumber(1900, 2100, "Enter a year with 4 digits."),
    dateJoined: z.string().refine(isRealDate, "Enter a date."),
    /** Left out for people who may not manage accounts. */
    staffId: z
      .union([z.literal(""), z.uuid()])
      .transform((value) => value || null)
      .optional(),
  })
  .refine(({ birthDay, birthMonth, birthYear }) => (birthDay === null) === (birthMonth === null) && (birthYear === null || birthDay !== null), {
    path: ["birthDay"],
    message: "Enter both the day and the month.",
  })
  // Without a year, 29 February is allowed.
  .refine(({ birthDay, birthMonth, birthYear }) => !birthDay || !birthMonth || isRealDate(`${birthYear ?? 2000}-${pad(birthMonth)}-${pad(birthDay)}`), {
    path: ["birthDay"],
    message: "That date does not exist.",
  });
export type WorkerValues = z.input<typeof workerSchema>;
/** When workers fill in their own details, the birthday is asked for too. */
export const ownDetailsSchema = workerSchema.refine(({ birthDay }) => birthDay !== null, { path: ["birthDay"], message: "Enter your birthday." });
export const linkNameSchema = z.object({ typed: z.string().trim().max(80) });
export const linkWorkerSchema = z.object({ workerId: z.uuid().nullable(), worker: ownDetailsSchema });

export const workerUpdateSchema = z.object({ id: z.uuid(), worker: workerSchema });
export const workerIdSchema = z.object({ id: z.uuid() });
export const workerStatusSchema = z.object({ id: z.uuid(), status: z.enum(["active", "inactive"]) });
export const workerPhotoSchema = z.object({ id: z.uuid(), photo: z.instanceof(File, { message: "Choose a photo." }).nullable() });

const status = z.enum(["present", "late", "absent", "excused"]);
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a time.");
export const workerMarkSchema = z.object({
  serviceId: z.uuid(),
  workerId: z.uuid(),
  mark: z.object({ status, arrivalTime: clock.nullish() }).nullable(),
});
export const workerCorrectionSchema = z.object({
  serviceId: z.uuid(),
  workerId: z.uuid(),
  status,
  reason: z.string().trim().min(1, "Give a reason.").max(200, "Keep this under 200 characters."),
});
