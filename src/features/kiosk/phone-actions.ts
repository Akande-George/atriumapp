"use server";

import type { z } from "zod";
import { data } from "@/data";
import type { FamilyRegistrationResult, PhoneFamily } from "@/data/contracts";
import { runAction } from "@/features/action";
import type { ActionResult } from "@/lib/action-result";
import { familyRegistrationSchema, phoneSchema, phoneSignInSchema, pickupCodeSchema, toFamilyRegistration } from "./schemas";

/** For a parent's own phone. The scan says which kiosk, and so which campus, never the browser. */
const visitor = {
  permission: "kiosk.use",
  getActor: () => data.visits.getVisitor(),
  signedOutMessage: "Please scan the code at the door again.",
  changesPage: false,
} as const;

export async function phoneFindFamilyAction(input: z.input<typeof phoneSchema>): Promise<ActionResult<PhoneFamily>> {
  return runAction({ ...visitor, schema: phoneSchema, input, run: (actor, { phone }) => data.kiosk.familyByPhone(actor, phone) });
}

export async function phoneSignInAction(input: z.input<typeof phoneSignInSchema>): Promise<ActionResult<{ code: string }>> {
  return runAction({
    ...visitor,
    schema: phoneSignInSchema,
    input,
    run: async (actor, { serviceId, phone, childIds, sent }) => {
      const pass = await data.kiosk.signInByPhone(actor, serviceId, phone, childIds, sent);
      await data.visits.savePass(actor, pass);
      return { code: pass.code };
    },
  });
}

export async function phoneReceiveAction(input: z.input<typeof pickupCodeSchema>): Promise<ActionResult<{ firstNames: string[] }>> {
  return runAction({ ...visitor, schema: pickupCodeSchema, input, run: (actor, { code }) => data.kiosk.requestPickup(actor, code) });
}

export async function phoneRegisterAction(input: z.input<typeof familyRegistrationSchema>): Promise<ActionResult<FamilyRegistrationResult>> {
  return runAction({
    ...visitor,
    schema: familyRegistrationSchema,
    input,
    run: (actor, details) => data.kiosk.registerFamily(actor, toFamilyRegistration(details)),
  });
}
