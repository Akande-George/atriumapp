"use server";

import { redirect } from "next/navigation";
import type { z } from "zod";
import { data } from "@/data";
import type { WorkerMark, WorkerRegister } from "@/data/contracts";
import { runAction } from "@/features/action";
import { csvSchema } from "@/features/children/schemas";
import { serviceIdSchema } from "@/features/services/schemas";
import type { ActionResult } from "@/lib/action-result";
import type { ImportPreview } from "@/lib/import-columns";
import { checkWorkerImport } from "./import";
import {
  workerCorrectionSchema,
  workerIdSchema,
  workerMarkSchema,
  workerPhotoSchema,
  workerSchema,
  workerStatusSchema,
  workerUpdateSchema,
  type WorkerValues,
} from "./schemas";

export async function createWorkerAction(input: WorkerValues): Promise<ActionResult> {
  const result = await runAction({
    permission: "workers.manage",
    schema: workerSchema,
    input,
    changesPage: false,
    run: (actor, worker) => data.workers.create(actor, worker),
  });
  if (result.ok) redirect(`/workers/${result.data}`);
  return result;
}

export async function previewWorkerImportAction(input: z.input<typeof csvSchema>): Promise<ActionResult<ImportPreview>> {
  return runAction({
    permission: "workers.manage",
    schema: csvSchema,
    input,
    changesPage: false,
    run: async (actor, { csv }) => (await checkWorkerImport(actor, csv)).preview,
  });
}

export async function importWorkersAction(input: z.input<typeof csvSchema>): Promise<ActionResult<number>> {
  return runAction({
    permission: "workers.manage",
    schema: csvSchema,
    input,
    run: async (actor, { csv }) => data.workers.createMany(actor, (await checkWorkerImport(actor, csv)).ready),
  });
}

export async function updateWorkerAction(id: string, worker: WorkerValues): Promise<ActionResult> {
  const result = await runAction({
    permission: "workers.manage",
    schema: workerUpdateSchema,
    input: { id, worker },
    changesPage: false,
    run: (actor, input) => data.workers.update(actor, input.id, input.worker),
  });
  if (result.ok) redirect(`/workers/${id}`);
  return result;
}

export async function setWorkerStatusAction(input: z.input<typeof workerStatusSchema>): Promise<ActionResult> {
  return runAction({
    permission: "staff.manage",
    schema: workerStatusSchema,
    input,
    run: (actor, { id, status }) => data.workers.setStatus(actor, id, status),
  });
}

export async function deleteWorkerAction(input: z.input<typeof workerIdSchema>): Promise<ActionResult> {
  return runAction({
    permission: "workers.manage",
    schema: workerIdSchema,
    input,
    run: (actor, { id }) => data.workers.deletePermanently(actor, id),
  });
}

/** Sending no photo removes the current one. */
export async function saveWorkerPhotoAction(form: FormData): Promise<ActionResult> {
  return runAction({
    permission: "workers.manage",
    schema: workerPhotoSchema,
    input: { id: form.get("id"), photo: form.get("photo") },
    run: async (actor, { id, photo }) => data.files.setWorkerPhoto(actor, id, photo && new Uint8Array(await photo.arrayBuffer())),
  });
}

export async function loadWorkerRegisterAction(input: z.input<typeof serviceIdSchema>): Promise<ActionResult<Omit<WorkerRegister, "service">>> {
  return runAction({
    permission: "attendance.mark",
    schema: serviceIdSchema,
    input,
    changesPage: false,
    run: async (actor, { id }) => {
      const { rows, blocks } = await data.workerAttendance.register(actor, id);
      return { rows, blocks };
    },
  });
}

export async function markWorkerAction(input: z.input<typeof workerMarkSchema>): Promise<ActionResult<WorkerMark | null>> {
  return runAction({
    permission: "attendance.mark",
    schema: workerMarkSchema,
    input,
    changesPage: false,
    run: (actor, { serviceId, workerId, mark }) => data.workerAttendance.mark(actor, serviceId, workerId, mark),
  });
}

export async function correctWorkerAction(input: z.input<typeof workerCorrectionSchema>): Promise<ActionResult> {
  return runAction({
    permission: "workers.manage",
    schema: workerCorrectionSchema,
    input,
    run: (actor, { serviceId, workerId, status, reason }) => data.workerAttendance.correct(actor, serviceId, workerId, status, reason),
  });
}
