"use server";

import type { z } from "zod";
import { data } from "@/data";
import type { SignInRepository } from "@/data/contracts";
import { runAction } from "@/features/action";
import type { ActionResult } from "@/lib/action-result";
import { deskSignInSchema, signInOptionsSchema } from "./schemas";

export async function signInOptionsAction(
  input: z.input<typeof signInOptionsSchema>,
): Promise<ActionResult<Awaited<ReturnType<SignInRepository["options"]>>>> {
  return runAction({
    permission: "signin.assist",
    schema: signInOptionsSchema,
    input,
    changesPage: false,
    run: (actor, { serviceId, familyId }) => data.signIns.options(actor, serviceId, familyId),
  });
}

export async function deskSignInAction(input: z.input<typeof deskSignInSchema>): Promise<ActionResult<{ code: string }>> {
  return runAction({
    permission: "signin.assist",
    schema: deskSignInSchema,
    input,
    changesPage: false,
    run: (actor, { serviceId, familyId, childIds, broughtBy }) => data.signIns.signIn(actor, serviceId, familyId, childIds, broughtBy),
  });
}
