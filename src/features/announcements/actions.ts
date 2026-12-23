"use server";

import { redirect } from "next/navigation";
import type { z } from "zod";
import { data } from "@/data";
import { runAction } from "@/features/action";
import type { ActionResult } from "@/lib/action-result";
import { AppError } from "@/lib/errors";
import { imageTypeOf } from "@/lib/image-type";
import { announcementIdSchema, saveAnnouncementSchema } from "./schemas";

function readJson(value: FormDataEntryValue | null): unknown {
  try {
    return JSON.parse(String(value));
  } catch {
    return null;
  }
}

/** The answers arrive as JSON beside the picture, so both are saved in one step. */
export async function saveAnnouncementAction(form: FormData): Promise<ActionResult> {
  const result = await runAction({
    permission: "announcements.manage",
    schema: saveAnnouncementSchema,
    input: {
      id: form.get("id"),
      announcement: readJson(form.get("announcement")),
      image: form.get("image"),
      removeImage: form.get("removeImage") === "yes",
    },
    changesPage: false,
    run: async (actor, { id, announcement, image, removeImage }) => {
      const bytes = image && new Uint8Array(await image.arrayBuffer());
      // Checked before saving, so a bad picture does not leave half an announcement behind.
      if (bytes && !imageTypeOf(bytes)) throw new AppError("invalid", "Choose a JPEG, PNG or WebP picture.");
      const savedId = await data.announcements.save(actor, id, announcement);
      if (bytes || removeImage) await data.files.setAnnouncementImage(actor, savedId, bytes);
    },
  });
  if (result.ok) redirect("/announcements");
  return { ok: false, message: result.message, fieldErrors: result.fieldErrors };
}

export async function archiveAnnouncementAction(input: z.input<typeof announcementIdSchema>): Promise<ActionResult> {
  return runAction({
    permission: "announcements.manage",
    schema: announcementIdSchema,
    input,
    run: (actor, { id }) => data.announcements.archive(actor, id),
  });
}

export async function markAnnouncementReadAction(input: z.input<typeof announcementIdSchema>): Promise<ActionResult> {
  return runAction({
    permission: "staffArea.view",
    schema: announcementIdSchema,
    input,
    run: (actor, { id }) => data.announcements.markRead(actor, id),
  });
}
