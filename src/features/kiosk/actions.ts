"use server";

import type { z } from "zod";
import { data } from "@/data";
import type { KioskChild, SignInOption } from "@/data/contracts";
import { runAction } from "@/features/action";
import type { ActionResult } from "@/lib/action-result";
import { deskSignInSchema, familyLoginSchema, firstPinSchema, kioskSignInSchema, pickupCodeSchema, signInOptionsSchema } from "./schemas";

export async function findChildrenAction(input: z.input<typeof familyLoginSchema>): Promise<ActionResult<KioskChild[]>> {
  return runAction({
    permission: "kiosk.use",
    schema: familyLoginSchema,
    input,
    changesPage: false,
    run: (actor, { serviceId, ...login }) => data.kiosk.findChildren(actor, serviceId, login),
  });
}

export async function kioskSignInAction(input: z.input<typeof kioskSignInSchema>): Promise<ActionResult<{ code: string | null }>> {
  return runAction({
    permission: "kiosk.use",
    schema: kioskSignInSchema,
    input,
    changesPage: false,
    run: async (actor, { serviceId, childIds, ...login }) => {
      const { code } = await data.kiosk.signIn(actor, serviceId, login, childIds);
      return { code };
    },
  });
}

export async function requestPickupAction(input: z.input<typeof pickupCodeSchema>): Promise<ActionResult<{ firstNames: string[] }>> {
  return runAction({
    permission: "kiosk.use",
    schema: pickupCodeSchema,
    input,
    changesPage: false,
    run: (actor, { code }) => data.kiosk.requestPickup(actor, code),
  });
}

export async function setFirstPinAction(input: z.input<typeof firstPinSchema>): Promise<ActionResult> {
  return runAction({
    permission: "kiosk.use",
    schema: firstPinSchema,
    input,
    changesPage: false,
    run: (actor, details) => data.kiosk.setFirstPin(actor, details),
  });
}

export async function signInOptionsAction(
  input: z.input<typeof signInOptionsSchema>,
): Promise<ActionResult<{ hasPin: boolean; children: SignInOption[] }>> {
  return runAction({
    permission: "signin.assist",
    schema: signInOptionsSchema,
    input,
    changesPage: false,
    run: (actor, { serviceId, familyId }) => data.signIns.options(actor, serviceId, familyId),
  });
}

export async function deskSignInAction(input: z.input<typeof deskSignInSchema>): Promise<ActionResult<{ code: string | null }>> {
  return runAction({
    permission: "signin.assist",
    schema: deskSignInSchema,
    input,
    changesPage: false,
    run: (actor, { serviceId, familyId, childIds }) => data.signIns.signIn(actor, serviceId, familyId, childIds),
  });
}
