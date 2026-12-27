"use server";

import { z } from "zod";
import { data } from "@/data";
import type { KioskChild, PhonePickup } from "@/data/contracts";
import { runAction } from "@/features/action";
import type { ActionResult } from "@/lib/action-result";
import { AppError } from "@/lib/errors";
import {
  collectPhoneSchema,
  familyLoginSchema,
  firstPinSchema,
  kioskSignInSchema,
  pickupCodeSchema,
  pickupRegistrationSchema,
  toPickupRegistration,
} from "./schemas";

/** For a parent's own phone. The scan says which kiosk, and so which campus, never the browser. */
const visitor = {
  permission: "kiosk.use",
  getActor: () => data.visits.getVisitor(),
  signedOutMessage: "Please scan the code at the door again.",
} as const;

export async function phoneFindChildrenAction(input: z.input<typeof familyLoginSchema>): Promise<ActionResult<KioskChild[]>> {
  return runAction({
    ...visitor,
    schema: familyLoginSchema,
    input,
    changesPage: false,
    run: (actor, { serviceId, ...login }) => data.kiosk.findChildren(actor, serviceId, login),
  });
}

export async function phoneSignInAction(input: z.input<typeof kioskSignInSchema>): Promise<ActionResult<{ code: string | null }>> {
  return runAction({
    ...visitor,
    schema: kioskSignInSchema,
    input,
    run: async (actor, { serviceId, childIds, ...login }) => {
      const { code, pickupCodeId } = await data.kiosk.signIn(actor, serviceId, login, childIds);
      // No code means another phone or the kiosk was given it, so this phone must not learn it here.
      if (code) await data.visits.savePass(actor, { pickupCodeId, code });
      return { code };
    },
  });
}

export async function phoneRequestPickupAction(input: z.input<typeof pickupCodeSchema>): Promise<ActionResult<{ firstNames: string[] }>> {
  return runAction({
    ...visitor,
    schema: pickupCodeSchema,
    input,
    changesPage: false,
    run: (actor, { code }) => data.kiosk.requestPickup(actor, code),
  });
}

export async function phoneCollectByPhoneAction(input: z.input<typeof collectPhoneSchema>): Promise<ActionResult<PhonePickup>> {
  return runAction({
    ...visitor,
    schema: collectPhoneSchema,
    input,
    changesPage: false,
    run: (actor, { phone }) => data.kiosk.requestPickupByPhone(actor, phone),
  });
}

export async function phoneRegisterForPickupAction(input: z.input<typeof pickupRegistrationSchema>): Promise<ActionResult> {
  return runAction({
    ...visitor,
    schema: pickupRegistrationSchema,
    input,
    changesPage: false,
    run: (actor, details) => data.kiosk.registerForPickup(actor, details.serviceId, toPickupRegistration(details)),
  });
}

export async function phoneSetFirstPinAction(input: z.input<typeof firstPinSchema>): Promise<ActionResult> {
  return runAction({
    ...visitor,
    schema: firstPinSchema,
    input,
    changesPage: false,
    run: (actor, details) => data.kiosk.setFirstPin(actor, details),
  });
}

/** Asks for pickup without typing the code. The parent must have scanned the code at the door just now. */
export async function phoneCollectAction(input: Record<string, never>): Promise<ActionResult<{ firstNames: string[] }>> {
  return runAction({
    ...visitor,
    schema: z.object({}),
    input,
    run: async (actor) => {
      const saved = await data.visits.getPass();
      if (!saved || !(await data.kiosk.family(actor, saved.pass))) {
        throw new AppError("conflict", "Your children are not signed in here now. Please ask someone at the desk.");
      }
      return data.kiosk.requestPickup(actor, saved.pass.code);
    },
  });
}

/** For a borrowed phone. */
export async function forgetPhoneAction(): Promise<void> {
  await data.visits.forget();
}
