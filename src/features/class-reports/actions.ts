"use server";

import type { z } from "zod";
import { data } from "@/data";
import { runAction } from "@/features/action";
import type { ActionResult } from "@/lib/action-result";
import { classReportSchema } from "./schemas";

export async function saveClassReportAction(input: z.input<typeof classReportSchema>): Promise<ActionResult> {
  return runAction({
    permission: "classReports.write",
    schema: classReportSchema,
    input,
    run: (actor, { serviceId, classId, texts }) => data.classReports.save(actor, serviceId, classId, texts),
  });
}
