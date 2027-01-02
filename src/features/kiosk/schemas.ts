import { z } from "zod";
import { careSchema, childDetailsSchema, personSchema } from "@/features/children/schemas";

const serviceId = z.uuid("Choose a service.");
const phone = z.string().trim().min(5, "Enter your phone number.").max(30, "Enter your phone number.");
const childIds = z.array(z.uuid()).min(1, "Choose at least one child.").max(20);

export const phoneSchema = z.object({ phone });
const sentPerson = z.object({ name: z.string().trim().min(1, "Enter your name.").max(80, "Keep this under 80 characters."), phone });
export const phoneSignInSchema = z.object({ phone, serviceId, childIds, sent: sentPerson.nullable() });
export const pickupCodeSchema = z.object({ code: z.string().regex(/^\d{4}$/, "Enter the 4 numbers of the code.") });

/** Lets each check below run at once, so every missing answer shows on the first try. */
const always = { when: () => true };
const text = (max = 80) => z.string().trim().max(max, `Keep this under ${max} characters.`);
/** Filled in on a phone, for children nobody has registered. */
export const familyRegistrationSchema = z
  .object({
    phone,
    /** Decides which answers are asked for. The server looks the number up again. */
    isKnown: z.boolean(),
    name: text().min(1, "Enter your name."),
    relation: z.enum(["", "Mother", "Father", "Guardian", "pickup"]),
    relationship: text(40),
    parentName: text(),
    parentPhone: text(30),
    children: z
      .array(
        childDetailsSchema
          .pick({ firstName: true, lastName: true, gender: true, dateOfBirth: true })
          .extend({ allergies: careSchema.shape.allergies }),
      )
      .min(1, "Add at least one child.")
      .max(8),
    pickups: z.array(personSchema.pick({ fullName: true, relationship: true, phone: true })).max(5),
    consent: z.boolean(),
    /** Asked for only when a child turned out to be registered by the other parent. */
    joinPhone: text(30).optional(),
  })
  .refine((value) => value.isKnown || value.relation, { path: ["relation"], message: "Choose who you are.", ...always })
  .refine((value) => value.relation !== "pickup" || value.relationship?.trim(), {
    path: ["relationship"],
    message: "Say how you know the family.",
    ...always,
  })
  .refine((value) => value.relation !== "pickup" || value.parentName?.trim(), { path: ["parentName"], message: "Enter the parent's name.", ...always })
  .refine((value) => value.relation !== "pickup" || (value.parentPhone?.trim().length ?? 0) >= 5, {
    path: ["parentPhone"],
    message: "Enter the parent's phone number.",
    ...always,
  })
  .refine((value) => value.consent === true, { path: ["consent"], message: "We cannot save the details without this.", ...always });
/** The link is for parents and guardians. Someone they sent registers at the door, with the children. */
export const linkRegistrationSchema = familyRegistrationSchema.refine((value) => value.relation !== "pickup", {
  path: ["relation"],
  message: "Choose who you are.",
});
export type FamilyRegistrationValues = z.input<typeof familyRegistrationSchema>;
export type FamilyRegistrationOutput = z.output<typeof familyRegistrationSchema>;

/** Only a mother or father may say who else can collect. */
export const isParent = (relation: string) => relation === "Mother" || relation === "Father";

/** What the repository needs. People added by anyone but a parent are left out. */
export function toFamilyRegistration({ phone, name, children, isKnown, relation, joinPhone, ...value }: FamilyRegistrationOutput) {
  const isSent = relation === "pickup";
  return {
    phone,
    name,
    children,
    joinPhone: joinPhone || null,
    family: isKnown
      ? null
      : {
          relationship: isSent ? value.relationship : relation,
          parent: isSent ? { name: value.parentName, phone: value.parentPhone } : null,
          pickups: isParent(relation) ? value.pickups : [],
        },
  };
}
export const signInOptionsSchema = z.object({ serviceId: z.uuid(), familyId: z.uuid() });
export const deskSignInSchema = signInOptionsSchema.extend({
  childIds,
  broughtBy: z.union([z.object({ personId: z.uuid() }), sentPerson], "Say who is bringing the children."),
});
