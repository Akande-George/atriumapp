"use server";

import { redirect } from "next/navigation";
import type { z } from "zod";
import { data } from "@/data";
import type { Register } from "@/data/contracts";
import { runAction } from "@/features/action";
import type { ActionResult } from "@/lib/action-result";
import type { Id } from "@/types";
import {
  checkInIdSchema,
  correctionSchema,
  deleteServiceSchema,
  enterCodeSchema,
  goneHomeSchema,
  manualReleaseSchema,
  markSchema,
  releaseSchema,
  serviceIdSchema,
  serviceSchema,
  serviceUpdateSchema,
} from "./schemas";

export async function createServiceAction(input: z.input<typeof serviceSchema>): Promise<ActionResult<Id>> {
  return runAction({
    permission: "services.manage",
    schema: serviceSchema,
    input,
    run: (actor, values) => data.services.create(actor, values),
  });
}

export async function updateServiceAction(input: z.input<typeof serviceUpdateSchema>): Promise<ActionResult> {
  return runAction({
    permission: "services.manage",
    schema: serviceUpdateSchema,
    input,
    run: (actor, { id, ...values }) => data.services.update(actor, id, values),
  });
}

export async function closeServiceAction(input: z.input<typeof serviceIdSchema>): Promise<ActionResult> {
  return runAction({
    permission: "services.manage",
    schema: serviceIdSchema,
    input,
    run: (actor, { id }) => data.services.close(actor, id),
  });
}

export async function deleteServiceAction(input: z.input<typeof deleteServiceSchema>): Promise<ActionResult> {
  const result = await runAction({
    permission: "services.delete",
    schema: deleteServiceSchema,
    input,
    changesPage: false,
    run: (actor, { id, typedName }) => data.services.deletePermanently(actor, id, typedName),
  });
  if (result.ok) redirect("/services");
  return result;
}

/** Each tap is saved on its own. The register keeps its own state, so the page is not loaded again. */
export async function markAttendanceAction(input: z.input<typeof markSchema>): Promise<ActionResult> {
  return runAction({
    permission: "attendance.mark",
    schema: markSchema,
    input,
    changesPage: false,
    run: (actor, { serviceId, childId, status }) => data.attendance.mark(actor, serviceId, childId, status),
  });
}

/** Lets an open register pick up marks made on other phones. */
export async function loadRegisterAction(input: z.input<typeof serviceIdSchema>): Promise<ActionResult<Register>> {
  return runAction({
    permission: "services.view",
    schema: serviceIdSchema,
    input,
    changesPage: false,
    run: (actor, { id }) => data.attendance.register(actor, id),
  });
}

export async function correctAttendanceAction(input: z.input<typeof correctionSchema>): Promise<ActionResult> {
  return runAction({
    permission: "attendance.correct",
    schema: correctionSchema,
    input,
    run: (actor, { serviceId, childId, status, reason }) => data.attendance.correct(actor, serviceId, childId, status, reason),
  });
}

export async function viewPickupWarningAction(input: z.input<typeof checkInIdSchema>): Promise<ActionResult<string | null>> {
  return runAction({
    permission: "pickup.confirm",
    schema: checkInIdSchema,
    input,
    changesPage: false,
    run: (actor, { checkInId }) => data.pickups.viewWarning(actor, checkInId),
  });
}

export async function enterPickupCodeAction(input: z.input<typeof enterCodeSchema>): Promise<ActionResult> {
  return runAction({
    permission: "pickup.confirm",
    schema: enterCodeSchema,
    input,
    run: (actor, { serviceId, code }) => data.pickups.enterCode(actor, serviceId, code),
  });
}

export async function releaseChildrenAction(input: z.input<typeof releaseSchema>): Promise<ActionResult> {
  return runAction({
    permission: "pickup.confirm",
    schema: releaseSchema,
    input,
    run: (actor, { items }) => data.pickups.releaseMany(actor, items),
  });
}

type GoneHomeValues = Omit<z.input<typeof goneHomeSchema>, "haveLeft"> & { haveLeft: boolean };

export async function signOutGoneHomeAction(input: GoneHomeValues): Promise<ActionResult> {
  return runAction({
    permission: "release.manual",
    schema: goneHomeSchema,
    input,
    run: (actor, { checkInIds, reason }) => data.pickups.signOutGoneHome(actor, checkInIds, reason),
  });
}

type ManualReleaseValues = Omit<z.input<typeof manualReleaseSchema>, "identityChecked"> & { identityChecked: boolean };

export async function releaseManuallyAction(input: ManualReleaseValues): Promise<ActionResult> {
  return runAction({
    permission: "release.manual",
    schema: manualReleaseSchema,
    input,
    run: (actor, { checkInId, collectorId, otherName, reason }) =>
      data.pickups.releaseManually(actor, checkInId, { collectorId, otherName, reason }),
  });
}
