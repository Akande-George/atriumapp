import { z } from "zod";
import { ROLES } from "@/types";

const text = (label: string, max = 100) =>
  z.string().trim().min(1, `Enter ${label}.`).max(max, `Keep this under ${max} characters.`);

const isTimezone = (value: string) => {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

export const campusSchema = z.object({
  name: text("the campus name", 60),
  address: text("the address", 200),
  timezone: z.string().refine(isTimezone, "Choose a timezone."),
  phoneCountryCode: z.string().regex(/^\+[1-9]\d{0,3}$/, "Enter a code such as +234."),
  logoText: text("the logo text", 30),
});
export type CampusFormValues = z.infer<typeof campusSchema>;

export const campusUpdateSchema = campusSchema.extend({ id: z.uuid() });
export const campusStatusSchema = z.object({ id: z.uuid(), active: z.boolean() });

export const settingsSchema = z.object({
  followUpAfterAbsences: z
    .number("Enter a number.")
    .int("Enter a whole number.")
    .min(1, "Enter 1 or more.")
    .max(20, "Enter 20 or less."),
});
export type SettingsFormValues = z.infer<typeof settingsSchema>;

export const layoutSchema = z.object({ layout: z.enum(["one", "two"]) });
export const blockNameSchema = z.object({ name: text("a block name", 40) });
export const renameBlockSchema = blockNameSchema.extend({ blockId: z.uuid() });
export const blockIdSchema = z.object({ blockId: z.uuid() });
export const assignClassSchema = z.object({ classId: z.uuid(), blockId: z.uuid() });
export const emptySchema = z.object({});

const age = z.number("Enter an age.").int("Use whole years.").min(0).max(25);
export const classListSchema = z.object({
  classes: z.array(z.object({ id: z.uuid(), name: text("a class name", 40), fromAge: age, upToAge: age })).min(1),
});
export type ClassListValues = z.infer<typeof classListSchema>;

export const staffAccessSchema = z.object({
  role: z.enum(ROLES),
  blockIds: z.array(z.uuid()),
  classIds: z.array(z.uuid()),
});
export const staffInviteSchema = staffAccessSchema.extend({
  fullName: text("a name"),
  email: z.email("Enter a valid email address."),
});
export type StaffInviteValues = z.infer<typeof staffInviteSchema>;
export const staffUpdateSchema = staffAccessSchema.extend({ staffId: z.uuid() });
export const staffStatusSchema = z.object({ staffId: z.uuid(), status: z.enum(["active", "inactive"]) });
