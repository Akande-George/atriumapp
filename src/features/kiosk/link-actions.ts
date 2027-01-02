"use server";

import type { z } from "zod";
import { data } from "@/data";
import { runAction } from "@/features/action";
import { clientAddress } from "@/features/client-address";
import type { ActionResult } from "@/lib/action-result";
import { linkRegistrationSchema, phoneSchema, toFamilyRegistration } from "./schemas";

/** For the public registration link. The server looks the campus up by its name in the address, and only what a kiosk may do is possible. */
const visitorOf = (campus: string) =>
  ({
    permission: "kiosk.use",
    getActor: async () => data.visits.getLinkVisitor(campus, await clientAddress()),
    signedOutMessage: "Registration is not open here. Please ask someone at the church.",
    changesPage: false,
  }) as const;

/** Anyone can open the link and type a number, so it gives first letters, never names. */
export async function linkFindAction(campus: string, input: z.input<typeof phoneSchema>): Promise<ActionResult<{ isKnown: boolean; initials: string[] }>> {
  return runAction({
    ...visitorOf(campus),
    schema: phoneSchema,
    input,
    run: async (actor, { phone }) => {
      const { isKnown, children } = await data.kiosk.familyByPhone(actor, phone);
      return { isKnown, initials: children.map((child) => `${[...child.firstName][0]}.`) };
    },
  });
}

/** Never returns the family, because a parent who joins one may not know all of its children. */
export async function linkRegisterAction(
  campus: string,
  input: z.input<typeof linkRegistrationSchema>,
): Promise<ActionResult<{ saved: true; family: null } | { saved: false; childNames: string[] }>> {
  return runAction({
    ...visitorOf(campus),
    schema: linkRegistrationSchema,
    input,
    run: async (actor, details) => {
      const result = await data.kiosk.registerFamily(actor, toFamilyRegistration(details));
      return result.saved ? { saved: true as const, family: null } : result;
    },
  });
}
