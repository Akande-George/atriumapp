"use server";

import type { z } from "zod";
import { data } from "@/data";
import type { CopySkip } from "@/data/contracts";
import { runAction } from "@/features/action";
import type { ActionResult } from "@/lib/action-result";
import { copyScheduleSchema, peopleSchema, personSchema, postIdSchema, saveDetailsSchema, savePostSchema } from "./schemas";

export async function saveScheduleDetailsAction(input: z.input<typeof saveDetailsSchema>): Promise<ActionResult> {
  return runAction({
    permission: "schedules.manage",
    schema: saveDetailsSchema,
    input,
    run: (actor, { serviceId, details }) => data.schedules.saveDetails(actor, serviceId, details),
  });
}

export async function savePostAction(input: z.input<typeof savePostSchema>): Promise<ActionResult> {
  return runAction({
    permission: "schedules.manage",
    schema: savePostSchema,
    input,
    run: (actor, { serviceId, postId, post }) => data.schedules.savePost(actor, serviceId, postId, post),
  });
}

export async function removePostAction(input: z.input<typeof postIdSchema>): Promise<ActionResult> {
  return runAction({
    permission: "schedules.manage",
    schema: postIdSchema,
    input,
    run: (actor, { postId }) => data.schedules.removePost(actor, postId),
  });
}

export async function addPeopleAction(input: z.input<typeof peopleSchema>): Promise<ActionResult> {
  return runAction({
    permission: "schedules.manage",
    schema: peopleSchema,
    input,
    run: (actor, { postId, workerIds }) => data.schedules.addPeople(actor, postId, workerIds),
  });
}

export async function removePersonAction(input: z.input<typeof personSchema>): Promise<ActionResult> {
  return runAction({
    permission: "schedules.manage",
    schema: personSchema,
    input,
    run: (actor, { postId, workerId }) => data.schedules.removePerson(actor, postId, workerId),
  });
}

export async function makeLeadAction(input: z.input<typeof personSchema>): Promise<ActionResult> {
  return runAction({
    permission: "schedules.manage",
    schema: personSchema,
    input,
    run: (actor, { postId, workerId }) => data.schedules.makeLead(actor, postId, workerId),
  });
}

export async function copyScheduleAction(input: z.input<typeof copyScheduleSchema>): Promise<ActionResult<CopySkip[]>> {
  return runAction({
    permission: "schedules.manage",
    schema: copyScheduleSchema,
    input,
    run: (actor, { serviceId, targetIds }) => data.schedules.copyTo(actor, serviceId, targetIds),
  });
}
