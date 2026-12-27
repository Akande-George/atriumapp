"use server";

import type { z } from "zod";
import { data } from "@/data";
import type { SignInOption } from "@/data/contracts";
import { runAction } from "@/features/action";
import type { ActionResult } from "@/lib/action-result";
import { deskSignInSchema, signInOptionsSchema } from "./schemas";

export async function signInOptionsAction(
  input: z.input<typeof signInOptionsSchema>,
): Promise<ActionResult<SignInOption[]>> {
  return runAction({
    permission: "signin.assist",
    schema: signInOptionsSchema,
    input,
    changesPage: false,
    run: async (actor, { serviceId, familyId }) => (await data.signIns.options(actor, serviceId, familyId)).children,
  });
}

export async function deskSignInAction(input: z.input<typeof deskSignInSchema>): Promise<ActionResult> {
  return runAction({
    permission: "signin.assist",
    schema: deskSignInSchema,
    input,
    changesPage: false,
    run: async (actor, { serviceId, familyId, childIds }) => {
      await data.signIns.signIn(actor, serviceId, familyId, childIds);
    },
  });
}
