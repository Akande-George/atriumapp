import { z } from "zod";
import { newPinSchema } from "@/features/children/schemas";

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
export const signInOptionsSchema = z.object({ serviceId: z.uuid(), familyId: z.uuid() });
export const deskSignInSchema = signInOptionsSchema.extend({ childIds });
