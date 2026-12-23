"use server";

import { redirect } from "next/navigation";
import type { z } from "zod";
import { data } from "@/data";
import { runAction } from "@/features/action";
import type { ActionResult } from "@/lib/action-result";
import { toCsv } from "@/lib/csv";
import { exportReportSchema, overallReportSchema, periodSchema, serviceReportSchema } from "./schemas";

export async function exportReportAction(input: z.input<typeof exportReportSchema>): Promise<ActionResult<string>> {
  return runAction({
    permission: "data.export",
    schema: exportReportSchema,
    input,
    changesPage: false,
    run: async (actor, { filter, view }) => toCsv(await data.reports.exportRows(actor, filter, view)),
  });
}

export async function saveServiceReportAction(input: z.input<typeof serviceReportSchema>): Promise<ActionResult> {
  return runAction({
    permission: "reports.submit",
    schema: serviceReportSchema,
    input,
    run: (actor, { serviceId, texts }) => data.serviceReports.saveDraft(actor, serviceId, texts),
  });
}

export async function submitServiceReportAction(input: z.input<typeof serviceReportSchema>): Promise<ActionResult> {
  const result = await runAction({
    permission: "reports.submit",
    schema: serviceReportSchema,
    input,
    changesPage: false,
    run: (actor, { serviceId, texts }) => data.serviceReports.submit(actor, serviceId, texts),
  });
  if (result.ok) redirect(`/services/${input.serviceId}/report`);
  return result;
}

export async function startOverallReportAction(input: z.input<typeof periodSchema>): Promise<ActionResult> {
  const result = await runAction({
    permission: "reports.overall",
    schema: periodSchema,
    input,
    changesPage: false,
    run: (actor, period) => data.overallReports.start(actor, period),
  });
  if (result.ok) redirect(`/reports/overall/${result.data}`);
  return result;
}

export async function saveOverallReportAction(input: z.input<typeof overallReportSchema>): Promise<ActionResult> {
  return runAction({
    permission: "reports.overall",
    schema: overallReportSchema,
    input,
    run: (actor, { id, texts }) => data.overallReports.save(actor, id, texts),
  });
}

export async function finishOverallReportAction(input: z.input<typeof overallReportSchema>): Promise<ActionResult> {
  return runAction({
    permission: "reports.overall",
    schema: overallReportSchema,
    input,
    run: (actor, { id, texts }) => data.overallReports.finish(actor, id, texts),
  });
}
