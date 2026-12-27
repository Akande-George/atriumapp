import { z } from "zod";
import { careSchema, childDetailsSchema, newPinSchema, personSchema } from "@/features/children/schemas";

const fourDigits = (message: string) => z.string().regex(/^\d{4}$/, message);
const login = {
  serviceId: z.uuid("Choose a service."),
  phone: z.string().trim().min(5, "Enter your phone number.").max(30, "Enter your phone number."),
  pin: fourDigits("Enter your 4-digit PIN."),
};
const childIds = z.array(z.uuid()).min(1, "Choose at least one child.").max(20);

export const familyLoginSchema = z.object(login);
export const kioskSignInSchema = z.object({ ...login, childIds });
export const pickupCodeSchema = z.object({ code: fourDigits("Enter your 4-digit pickup code.") });
export const firstPinSchema = pickupCodeSchema.extend({ phone: login.phone, pin: newPinSchema });
export const collectPhoneSchema = z.object({ phone: login.phone });

/** Lets each check below run at once, so every missing answer shows on the first try. */
const always = { when: () => true };
const text = (max = 80) => z.string().trim().max(max, `Keep this under ${max} characters.`);
/** Filled in by the person collecting, for children nobody has registered. */
export const pickupRegistrationSchema = z
  .object({
    serviceId: login.serviceId,
    phone: login.phone,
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
export type PickupRegistrationValues = z.input<typeof pickupRegistrationSchema>;
export type PickupRegistrationOutput = z.output<typeof pickupRegistrationSchema>;

/** Only a mother or father may say who else can collect. */
export const isParent = (relation: string) => relation === "Mother" || relation === "Father";

/** What the repository needs. People added by anyone but a parent are left out. */
export function toPickupRegistration({ phone, name, children, isKnown, relation, ...value }: PickupRegistrationOutput) {
  const isSent = relation === "pickup";
  return {
    phone,
    name,
    children,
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
export const deskSignInSchema = signInOptionsSchema.extend({ childIds });
