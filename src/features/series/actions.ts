"use server";

import { redirect } from "next/navigation";
import type { z } from "zod";
import { data } from "@/data";
import { runAction } from "@/features/action";
import { readJson } from "@/features/read-json";
import type { ActionResult } from "@/lib/action-result";
import { AppError } from "@/lib/errors";
import { imageTypeOf } from "@/lib/image-type";
import {
  createLessonSchema,
  duplicateSchema,
  lessonFileSchema,
  lessonMoveSchema,
  lessonTaughtSchema,
  lessonTeacherSchema,
  recordIdSchema,
  removeLessonFileSchema,
  saveSeriesSchema,
  updateLessonSchema,
  type LessonValues,
} from "./schemas";

/** The answers arrive as JSON beside the cover, so both are saved in one step. */
export async function saveSeriesAction(form: FormData): Promise<ActionResult> {
  const result = await runAction({
    permission: "series.manage",
    schema: saveSeriesSchema,
    input: {
      id: form.get("id"),
      series: readJson(form.get("series")),
      image: form.get("image"),
      removeImage: form.get("removeImage") === "yes",
    },
    changesPage: false,
    run: async (actor, { id, series, image, removeImage }) => {
      const bytes = image && new Uint8Array(await image.arrayBuffer());
      if (bytes && !imageTypeOf(bytes)) throw new AppError("invalid", "Choose a JPEG, PNG or WebP picture.");
      const savedId = id ?? (await data.series.create(actor, series));
      if (id) await data.series.update(actor, id, series);
      if (bytes || removeImage) await data.files.setSeriesCover(actor, savedId, bytes);
      return savedId;
    },
  });
  if (result.ok) redirect(`/series/${result.data}`);
  return result;
}

export async function shareSeriesAction(input: z.input<typeof recordIdSchema>): Promise<ActionResult> {
  return runAction({ permission: "series.share", schema: recordIdSchema, input, run: (actor, { id }) => data.series.share(actor, id) });
}

export async function duplicateSeriesAction(input: z.input<typeof duplicateSchema>): Promise<ActionResult> {
  const result = await runAction({
    permission: "series.manage",
    schema: duplicateSchema,
    input,
    changesPage: false,
    run: (actor, { id, title, startDate }) => data.series.duplicate(actor, id, { title, startDate }),
  });
  if (result.ok) redirect(`/series/${result.data}`);
  return result;
}

export async function archiveSeriesAction(input: z.input<typeof recordIdSchema>): Promise<ActionResult> {
  const result = await runAction({
    permission: "series.manage",
    schema: recordIdSchema,
    input,
    changesPage: false,
    run: (actor, { id }) => data.series.archive(actor, id),
  });
  if (result.ok) redirect("/series");
  return result;
}

export async function createLessonAction(seriesId: string, lesson: LessonValues): Promise<ActionResult> {
  const result = await runAction({
    permission: "series.manage",
    schema: createLessonSchema,
    input: { seriesId, lesson },
    changesPage: false,
    run: (actor, input) => data.lessons.create(actor, input.seriesId, input.lesson),
  });
  if (result.ok) redirect(`/lessons/${result.data}`);
  return result;
}

export async function updateLessonAction(id: string, lesson: LessonValues): Promise<ActionResult> {
  const result = await runAction({
    permission: "series.manage",
    schema: updateLessonSchema,
    input: { id, lesson },
    changesPage: false,
    run: (actor, input) => data.lessons.update(actor, input.id, input.lesson),
  });
  if (result.ok) redirect(`/lessons/${id}`);
  return result;
}

export async function archiveLessonAction(input: z.input<typeof recordIdSchema>): Promise<ActionResult> {
  const result = await runAction({
    permission: "series.manage",
    schema: recordIdSchema,
    input,
    changesPage: false,
    run: (actor, { id }) => data.lessons.archive(actor, id),
  });
  if (result.ok) redirect(`/series/${result.data}`);
  return result;
}

export async function setLessonTeacherAction(input: z.input<typeof lessonTeacherSchema>): Promise<ActionResult> {
  return runAction({
    permission: "series.manage",
    schema: lessonTeacherSchema,
    input,
    run: (actor, { id, workerId }) => data.lessons.setTeacher(actor, id, workerId),
  });
}

export async function setLessonTaughtAction(input: z.input<typeof lessonTaughtSchema>): Promise<ActionResult> {
  return runAction({
    permission: "series.manage",
    schema: lessonTaughtSchema,
    input,
    run: (actor, { id, taught }) => data.lessons.setTaught(actor, id, taught),
  });
}

export async function moveLessonAction(input: z.input<typeof lessonMoveSchema>): Promise<ActionResult<number>> {
  return runAction({
    permission: "series.manage",
    schema: lessonMoveSchema,
    input,
    run: (actor, { id, date, shiftLater }) => data.lessons.move(actor, id, date, shiftLater),
  });
}

export async function addLessonFileAction(form: FormData): Promise<ActionResult> {
  return runAction({
    permission: "series.manage",
    schema: lessonFileSchema,
    input: { id: form.get("id"), file: form.get("file") },
    run: async (actor, { id, file }) => data.files.addLessonFile(actor, id, file.name, new Uint8Array(await file.arrayBuffer())),
  });
}

export async function removeLessonFileAction(input: z.input<typeof removeLessonFileSchema>): Promise<ActionResult> {
  return runAction({
    permission: "series.manage",
    schema: removeLessonFileSchema,
    input,
    run: (actor, { id, fileId }) => data.files.removeLessonFile(actor, id, fileId),
  });
}
