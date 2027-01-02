"use server";

import type { z } from "zod";
import { data } from "@/data";
import { runAction } from "@/features/action";
import type { ActionResult } from "@/lib/action-result";
import { classReportSchema } from "./schemas";

export async function saveClassReportAction(serviceId: string, input: Omit<z.input<typeof classReportSchema>, "serviceId">): Promise<ActionResult> {
  return runAction({
    permission: "classReports.write",
    schema: classReportSchema,
    input: { ...input, serviceId },
    run: (actor, report) => data.classReports.save(actor, report.serviceId, report.classId, report.texts),
  });
}
