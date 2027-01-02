"use server";

import type { z } from "zod";
import { data } from "@/data";
import type { LinkWorker } from "@/data/contracts";
import { runChecked } from "@/features/action";
import { clientAddress } from "@/features/client-address";
import { phoneSchema } from "@/features/kiosk/schemas";
import type { ActionResult } from "@/lib/action-result";
import { linkReportSchema } from "./schemas";

/** Nobody is signed in here. The repository checks the signed link and the phone number on every call. */
export async function linkFindWorkersAction(token: string, input: z.input<typeof phoneSchema>): Promise<ActionResult<LinkWorker[]>> {
  return runChecked({
    schema: phoneSchema,
    input,
    changesPage: false,
    run: async ({ phone }) => data.classReportLinks.findWorkers(String(token), phone, await clientAddress()),
  });
}

export async function linkSubmitReportAction(token: string, input: z.input<typeof linkReportSchema>): Promise<ActionResult<{ saved: true }>> {
  return runChecked({
    schema: linkReportSchema,
    input,
    run: async (report) => data.classReportLinks.submit(String(token), report, await clientAddress()),
  });
}
