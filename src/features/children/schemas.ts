import { z } from "zod";
import { EASY_PIN_MESSAGE, isEasyPin } from "@/lib/easy-pin";
import { isRealDate } from "@/lib/dates";

const required = (label: string, max = 80) => z.string().trim().min(1, `Enter ${label}.`).max(max, `Keep this under ${max} characters.`);
/** Empty text is saved as "not given". */
const optional = (max = 100) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .nullish()
    .transform((value) => value || null);
const date = (label: string) => z.string().refine(isRealDate, `Enter ${label}.`);

const detailsShape = {
  firstName: required("a first name"),
  lastName: required("a last name"),
  otherName: optional(80),
  preferredName: optional(80),
  gender: z
    .enum(["male", "female", ""])
    .nullable()
    .transform((value) => value || null),
  dateOfBirth: date("the date of birth"),
  homeAddress: optional(200),
  school: optional(),
  dateJoined: date("the date joined"),
};
const careShape = {
  allergies: optional(500),
  medicalNotes: optional(1000),
  specialNeeds: optional(1000),
  emergencyContactName: optional(),
  emergencyContactPhone: optional(30),
  doNotReleaseTo: optional(500),
};

export const childDetailsSchema = z.object(detailsShape);
export const careSchema = z.object(careShape);
export const childUpdateSchema = z.object({ id: z.uuid(), details: childDetailsSchema, care: careSchema });

/** Lets each check below run at once, so every missing answer shows on the first try. */
const always = { when: () => true };
export const newChildSchema = z
  .object({
    ...detailsShape,
    ...careShape,
    classId: z.string(),
    classReason: optional(200),
    familyId: z.uuid().nullable(),
    parentName: z.string().trim().max(80),
    relationship: z.string().trim().max(40),
    phone: z.string().trim().max(30),
    dataConsent: z.boolean(),
    photoConsent: z.enum(["yes", "no", ""]),
    consentGivenBy: z.string().trim().max(80),
  })
  .refine((value) => value.familyId || value.parentName?.trim(), { path: ["parentName"], message: "Enter the parent's name.", ...always })
  .refine((value) => value.familyId || value.phone?.trim(), { path: ["phone"], message: "Enter a phone number.", ...always })
  .refine((value) => !value.familyId || value.consentGivenBy?.trim(), {
    path: ["consentGivenBy"],
    message: "Enter who gave consent.",
    ...always,
  })
  .refine((value) => value.dataConsent === true, {
    path: ["dataConsent"],
    message: "A parent must agree before you can save their child's details.",
    ...always,
  })
  .refine((value) => !value.classId || value.classReason, { path: ["classReason"], message: "Give a reason for choosing this class.", ...always });
export type NewChildValues = z.input<typeof newChildSchema>;
export type NewChildOutput = z.output<typeof newChildSchema>;

export const createChildSchema = z.object({ child: newChildSchema, duplicatesConfirmed: z.boolean() });
export const childIdSchema = z.object({ id: z.uuid() });
export const childStatusSchema = z.object({ id: z.uuid(), status: z.enum(["active", "inactive"]) });
export const classChangeSchema = z.object({ id: z.uuid(), classId: z.uuid("Choose a class."), reason: required("a reason", 200) });
export const consentSchema = z.object({
  id: z.uuid(),
  kind: z.enum(["data", "photo"]),
  granted: z.boolean(),
  givenBy: required("who answered"),
});
export const childIdsSchema = z.object({ childIds: z.array(z.uuid()).min(1, "Choose at least one child.").max(5000) });
export const deleteChildSchema = z.object({ id: z.uuid(), typedName: required("the child's name", 170) });
export const csvSchema = z.object({ csv: z.string().min(1, "Choose a file.").max(500_000, "That file is too large.") });

export const familySearchSchema = z.object({ query: z.string().trim().max(80) });
/** One form is used for parents and for pickup people. Pickup people have no WhatsApp number or email. */
export const personSchema = z.object({
  fullName: required("a name"),
  relationship: required("how they are related", 40),
  phone: required("a phone number", 30),
  whatsapp: optional(30),
  email: z
    .email("Enter a valid email address.")
    .or(z.literal(""))
    .nullish()
    .transform((value) => value || null),
});
export type PersonValues = z.input<typeof personSchema>;
export const savePersonSchema = z.object({ familyId: z.uuid(), personId: z.uuid().nullable(), person: personSchema });
export const personIdSchema = z.object({ personId: z.uuid() });
export const newPinSchema = z
  .string()
  .regex(/^\d{4}$/, "Enter 4 digits.")
  .refine((pin) => !isEasyPin(pin), EASY_PIN_MESSAGE);
export const familyPinSchema = z.object({ familyId: z.uuid(), pin: newPinSchema });
export const transferSchema = z.object({ familyId: z.uuid(), toCampusId: z.uuid("Choose a campus.") });
export const photoSchema = z.object({
  target: z.enum(["child", "pickup"]),
  id: z.uuid(),
  photo: z.instanceof(File, { message: "Choose a photo." }).nullable(),
});
