"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { data } from "@/data";
import { getActor } from "@/features/session";
import type { ActionResult } from "@/lib/action-result";
import { AppError } from "@/lib/errors";

export async function signInAction(input: { staffId: string }): Promise<ActionResult> {
  const parsed = z.object({ staffId: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "Choose an account." };
  let home = "/dashboard";
  try {
    const actor = await data.auth.signIn(parsed.data.staffId);
    if (actor.role === "kiosk") home = "/kiosk";
  } catch (error) {
    if (error instanceof AppError) return { ok: false, message: error.message };
    throw error;
  }
  redirect(home);
}

export async function signOutAction(): Promise<void> {
  await data.auth.signOut();
  redirect("/login");
}

export async function selectDutyAction(input: { serviceId: string }): Promise<ActionResult> {
  const parsed = z.object({ serviceId: z.uuid() }).safeParse(input);
  const actor = await getActor();
  if (!parsed.success || !actor) return { ok: false, message: "Choose a duty from the list." };
  try {
    await data.auth.selectDuty(actor, parsed.data.serviceId);
  } catch (error) {
    if (error instanceof AppError) return { ok: false, message: "That duty has ended. Reload the page." };
    throw error;
  }
  redirect("/dashboard");
}

export async function selectCampusAction(input: { campusId: string | null }): Promise<ActionResult> {
  const parsed = z.object({ campusId: z.uuid().nullable() }).safeParse(input);
  const actor = await getActor();
  if (!parsed.success || !actor) return { ok: false, message: "Choose a campus from the list." };
  try {
    await data.auth.selectCampus(actor, parsed.data.campusId);
  } catch (error) {
    if (error instanceof AppError) return { ok: false, message: error.message };
    throw error;
  }
  redirect("/dashboard");
}
