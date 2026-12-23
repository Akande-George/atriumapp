"use server";

import { redirect } from "next/navigation";
import type { z } from "zod";
import { data } from "@/data";
import type { CareNotes, FamilySummary, SaveChildResult } from "@/data/contracts";
import { runAction } from "@/features/action";
import type { ActionResult } from "@/lib/action-result";
import { toCsv } from "@/lib/csv";
import type { ImportPreview } from "@/lib/import-columns";
import { checkImport, toNewChild } from "./import";
import {
  childIdSchema,
  childIdsSchema,
  childStatusSchema,
  childUpdateSchema,
  classChangeSchema,
  consentSchema,
  createChildSchema,
  csvSchema,
  deleteChildSchema,
  familyPinSchema,
  familySearchSchema,
  newChildSchema,
  personIdSchema,
  photoSchema,
  savePersonSchema,
  transferSchema,
} from "./schemas";

export async function createChildAction(input: z.input<typeof createChildSchema>): Promise<ActionResult<SaveChildResult>> {
  return runAction({
    permission: "children.register",
    schema: createChildSchema,
    input,
    run: (actor, { child, duplicatesConfirmed }) => data.children.create(actor, toNewChild(child), duplicatesConfirmed),
  });
}

export async function updateChildAction(input: z.input<typeof childUpdateSchema>): Promise<ActionResult> {
  return runAction({
    permission: "children.manage",
    schema: childUpdateSchema,
    input,
    run: (actor, { id, details, care }) => data.children.update(actor, id, details, care),
  });
}

/** Lets the edit page use the same form as new children. Family, class and consent in the form are ignored. */
export async function saveChildEditAction(
  id: string,
  { child }: { child: z.input<typeof newChildSchema> },
): Promise<ActionResult<SaveChildResult>> {
  const result = await updateChildAction({ id, details: child, care: child });
  return result.ok ? { ok: true, data: { saved: true, id, visible: true } } : result;
}

export async function viewCareNotesAction(input: z.input<typeof childIdSchema>): Promise<ActionResult<CareNotes>> {
  return runAction({
    permission: "children.view",
    schema: childIdSchema,
    input,
    changesPage: false,
    run: (actor, { id }) => data.children.viewCareNotes(actor, id),
  });
}

export async function setChildStatusAction(input: z.input<typeof childStatusSchema>): Promise<ActionResult> {
  return runAction({
    permission: "children.manage",
    schema: childStatusSchema,
    input,
    run: (actor, { id, status }) => data.children.setStatus(actor, id, status),
  });
}

export async function changeClassAction(input: z.input<typeof classChangeSchema>): Promise<ActionResult> {
  return runAction({
    permission: "children.manage",
    schema: classChangeSchema,
    input,
    run: (actor, { id, classId, reason }) => data.children.changeClass(actor, id, classId, reason),
  });
}

export async function recordConsentAction(input: z.input<typeof consentSchema>): Promise<ActionResult> {
  return runAction({
    permission: "children.manage",
    schema: consentSchema,
    input,
    run: (actor, { id, ...consent }) => data.children.recordConsent(actor, id, consent),
  });
}

export async function confirmMovesAction(input: z.input<typeof childIdsSchema>): Promise<ActionResult<number>> {
  return runAction({
    permission: "children.manage",
    schema: childIdsSchema,
    input,
    run: (actor, { childIds }) => data.children.confirmMoves(actor, childIds),
  });
}

export async function deleteChildAction(input: z.input<typeof deleteChildSchema>): Promise<ActionResult> {
  const result = await runAction({
    permission: "children.delete",
    schema: deleteChildSchema,
    input,
    changesPage: false,
    run: (actor, { id, typedName }) => data.children.deletePermanently(actor, id, typedName),
  });
  if (result.ok) redirect("/children");
  return result;
}

export async function exportChildrenAction(input: z.input<typeof childIdsSchema>): Promise<ActionResult<string>> {
  return runAction({
    permission: "data.export",
    schema: childIdsSchema,
    input,
    changesPage: false,
    run: async (actor, { childIds }) => toCsv(await data.children.exportRows(actor, childIds)),
  });
}

export async function previewImportAction(input: z.input<typeof csvSchema>): Promise<ActionResult<ImportPreview>> {
  return runAction({
    permission: "children.manage",
    schema: csvSchema,
    input,
    changesPage: false,
    run: async (actor, { csv }) => (await checkImport(actor, csv)).preview,
  });
}

export async function importChildrenAction(input: z.input<typeof csvSchema>): Promise<ActionResult<number>> {
  return runAction({
    permission: "children.manage",
    schema: csvSchema,
    input,
    run: async (actor, { csv }) => data.children.createMany(actor, (await checkImport(actor, csv)).ready),
  });
}

export async function searchFamiliesAction(input: z.input<typeof familySearchSchema>): Promise<ActionResult<FamilySummary[]>> {
  return runAction({
    permission: "families.search",
    schema: familySearchSchema,
    input,
    changesPage: false,
    run: (actor, { query }) => data.families.search(actor, query),
  });
}

export async function saveGuardianAction(input: z.input<typeof savePersonSchema>): Promise<ActionResult> {
  return runAction({
    permission: "children.manage",
    schema: savePersonSchema,
    input,
    run: (actor, { familyId, personId, person }) => data.families.saveGuardian(actor, familyId, personId, person),
  });
}

export async function removeGuardianAction(input: z.input<typeof personIdSchema>): Promise<ActionResult> {
  return runAction({
    permission: "children.manage",
    schema: personIdSchema,
    input,
    run: (actor, { personId }) => data.families.removeGuardian(actor, personId),
  });
}

export async function savePickupAction(input: z.input<typeof savePersonSchema>): Promise<ActionResult> {
  return runAction({
    permission: "children.manage",
    schema: savePersonSchema,
    input,
    run: (actor, { familyId, personId, person: { fullName, relationship, phone } }) =>
      data.families.savePickup(actor, familyId, personId, { fullName, relationship, phone }),
  });
}

export async function removePickupAction(input: z.input<typeof personIdSchema>): Promise<ActionResult> {
  return runAction({
    permission: "children.manage",
    schema: personIdSchema,
    input,
    run: (actor, { personId }) => data.families.removePickup(actor, personId),
  });
}

export async function setFamilyPinAction(input: z.input<typeof familyPinSchema>): Promise<ActionResult> {
  return runAction({
    permission: "children.register",
    schema: familyPinSchema,
    input,
    run: (actor, { familyId, pin }) => data.families.setPin(actor, familyId, pin),
  });
}

export async function transferFamilyAction(input: z.input<typeof transferSchema>): Promise<ActionResult> {
  const result = await runAction({
    permission: "families.transfer",
    schema: transferSchema,
    input,
    changesPage: false,
    run: (actor, { familyId, toCampusId }) => data.families.transfer(actor, familyId, toCampusId),
  });
  if (result.ok) redirect("/children");
  return result;
}

/** Sending no photo removes the current one. */
export async function savePhotoAction(form: FormData): Promise<ActionResult> {
  return runAction({
    permission: "children.manage",
    schema: photoSchema,
    input: { target: form.get("target"), id: form.get("id"), photo: form.get("photo") },
    run: async (actor, { target, id, photo }) => {
      const bytes = photo && new Uint8Array(await photo.arrayBuffer());
      if (target === "child") await data.files.setChildPhoto(actor, id, bytes);
      else await data.files.setPickupPhoto(actor, id, bytes);
    },
  });
}
