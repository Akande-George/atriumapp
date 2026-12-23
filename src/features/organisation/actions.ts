"use server";

import type { z } from "zod";
import { data } from "@/data";
import type { PasswordLink } from "@/data/contracts";
import { runAction } from "@/features/action";
import type { ActionResult } from "@/lib/action-result";
import {
  assignClassSchema,
  blockIdSchema,
  blockNameSchema,
  campusSchema,
  campusStatusSchema,
  campusUpdateSchema,
  classListSchema,
  emptySchema,
  layoutSchema,
  renameBlockSchema,
  settingsSchema,
  staffIdSchema,
  staffInviteSchema,
  staffStatusSchema,
  staffUpdateSchema,
} from "./schemas";

export async function createCampusAction(input: z.input<typeof campusSchema>): Promise<ActionResult> {
  return runAction({
    permission: "campuses.manage",
    schema: campusSchema,
    input,
    run: async (actor, values) => void (await data.campuses.create(actor, values)),
  });
}

export async function updateCampusAction(input: z.input<typeof campusUpdateSchema>): Promise<ActionResult> {
  return runAction({
    permission: "campuses.manage",
    schema: campusUpdateSchema,
    input,
    run: async (actor, { id, ...values }) => void (await data.campuses.update(actor, id, values)),
  });
}

export async function setCampusActiveAction(input: z.input<typeof campusStatusSchema>): Promise<ActionResult> {
  return runAction({
    permission: "campuses.manage",
    schema: campusStatusSchema,
    input,
    run: async (actor, { id, active }) => void (await data.campuses.setActive(actor, id, active)),
  });
}

export async function updateSettingsAction(input: z.input<typeof settingsSchema>): Promise<ActionResult> {
  return runAction({
    permission: "setup.manage",
    schema: settingsSchema,
    input,
    run: async (actor, values) => void (await data.campuses.updateSettings(actor, values)),
  });
}

export async function applyLayoutAction(input: z.input<typeof layoutSchema>): Promise<ActionResult> {
  return runAction({
    permission: "setup.manage",
    schema: layoutSchema,
    input,
    run: (actor, { layout }) => data.setup.applyStartingLayout(actor, layout),
  });
}

export async function addBlockAction(input: z.input<typeof blockNameSchema>): Promise<ActionResult> {
  return runAction({
    permission: "setup.manage",
    schema: blockNameSchema,
    input,
    run: async (actor, { name }) => void (await data.setup.addBlock(actor, name)),
  });
}

export async function renameBlockAction(input: z.input<typeof renameBlockSchema>): Promise<ActionResult> {
  return runAction({
    permission: "setup.manage",
    schema: renameBlockSchema,
    input,
    run: async (actor, { blockId, name }) => void (await data.setup.renameBlock(actor, blockId, name)),
  });
}

export async function removeBlockAction(input: z.input<typeof blockIdSchema>): Promise<ActionResult> {
  return runAction({
    permission: "setup.manage",
    schema: blockIdSchema,
    input,
    run: (actor, { blockId }) => data.setup.removeBlock(actor, blockId),
  });
}

export async function assignClassAction(input: z.input<typeof assignClassSchema>): Promise<ActionResult> {
  return runAction({
    permission: "setup.manage",
    schema: assignClassSchema,
    input,
    run: (actor, { classId, blockId }) => data.setup.assignClass(actor, classId, blockId),
  });
}

export async function finishSetupAction(input: z.input<typeof emptySchema>): Promise<ActionResult> {
  return runAction({
    permission: "setup.manage",
    schema: emptySchema,
    input,
    run: (actor) => data.setup.finish(actor),
  });
}

export async function updateClassesAction(input: z.input<typeof classListSchema>): Promise<ActionResult> {
  return runAction({
    permission: "classes.manage",
    schema: classListSchema,
    input,
    run: (actor, { classes }) => data.classes.updateAll(actor, classes),
  });
}

export async function inviteStaffAction(input: z.input<typeof staffInviteSchema>): Promise<ActionResult<PasswordLink>> {
  return runAction({
    permission: "staff.manage",
    schema: staffInviteSchema,
    input,
    run: async (actor, values) => data.staff.passwordLink(actor, await data.staff.invite(actor, values)),
  });
}

export async function updateStaffAction(input: z.input<typeof staffUpdateSchema>): Promise<ActionResult> {
  return runAction({
    permission: "staff.manage",
    schema: staffUpdateSchema,
    input,
    run: (actor, { staffId, role }) => data.staff.updateRole(actor, staffId, role),
  });
}

export async function setStaffStatusAction(input: z.input<typeof staffStatusSchema>): Promise<ActionResult> {
  return runAction({
    permission: "staff.manage",
    schema: staffStatusSchema,
    input,
    run: (actor, { staffId, status }) => data.staff.setStatus(actor, staffId, status),
  });
}

export async function passwordLinkAction(input: z.input<typeof staffIdSchema>): Promise<ActionResult<PasswordLink>> {
  return runAction({
    permission: "staff.manage",
    schema: staffIdSchema,
    input,
    changesPage: false,
    run: (actor, { staffId }) => data.staff.passwordLink(actor, staffId),
  });
}
