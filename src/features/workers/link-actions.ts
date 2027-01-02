"use server";

import type { z } from "zod";
import { data } from "@/data";
import type { LinkName } from "@/data/contracts";
import { runChecked } from "@/features/action";
import { clientAddress } from "@/features/client-address";
import type { ActionResult } from "@/lib/action-result";
import { linkNameSchema, linkWorkerSchema } from "./schemas";

/** Nobody is signed in here. The repository checks the signed link on every call. */
export async function linkFindNamesAction(token: string, input: z.input<typeof linkNameSchema>): Promise<ActionResult<LinkName[]>> {
  return runChecked({
    schema: linkNameSchema,
    input,
    changesPage: false,
    run: async ({ typed }) => data.workerLinks.findNames(String(token), typed, await clientAddress()),
  });
}

export async function linkSaveWorkerAction(token: string, input: z.input<typeof linkWorkerSchema>): Promise<ActionResult<{ saved: true }>> {
  return runChecked({
    schema: linkWorkerSchema,
    input,
    changesPage: false,
    run: async (details) => data.workerLinks.submit(String(token), details, await clientAddress()),
  });
}
