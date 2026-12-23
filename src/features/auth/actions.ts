"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { data } from "@/data";
import { getActor } from "@/features/session";
import type { ActionResult } from "@/lib/action-result";
import { AppError } from "@/lib/errors";
import type { Actor } from "@/types";
import { emailSchema, setPasswordSchema, signInSchema } from "./schemas";

/** Opens the right first page, or says why not. */
async function enter(signIn: () => Promise<Actor>): Promise<ActionResult> {
  let home = "/dashboard";
  try {
    if ((await signIn()).role === "kiosk") home = "/kiosk";
  } catch (error) {
    if (error instanceof AppError) return { ok: false, message: error.message };
    // Only the kind of error is logged, because messages could hold personal details.
    console.error("Sign-in failed:", error instanceof Error ? error.name : "unknown error");
    return { ok: false, message: "Sign-in is not working right now. Try again in a few minutes." };
  }
  redirect(home);
}

export async function signInAction(input: z.input<typeof signInSchema>): Promise<ActionResult> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Enter your email address and password." };
  return enter(() => data.auth.signIn(parsed.data.email, parsed.data.password));
}

export async function setPasswordAction(input: z.input<typeof setPasswordSchema>): Promise<ActionResult> {
  const parsed = setPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Use 10 to 72 characters." };
  return enter(() => data.auth.setPassword(parsed.data.link, parsed.data.password));
}

/**
 * Vercel sets its own header, which a browser cannot. Elsewhere the last entry is the one the nearest proxy added,
 * so the app must sit behind a proxy that writes it.
 */
async function clientAddress(): Promise<string | null> {
  const sent = await headers();
  const list = sent.get(process.env.VERCEL ? "x-vercel-forwarded-for" : "x-forwarded-for");
  return list?.split(",").at(-1)?.trim() || null;
}

/** Gives the same answer whether or not the address has an account. */
export async function requestPasswordLinkAction(input: z.input<typeof emailSchema>): Promise<ActionResult> {
  const parsed = emailSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Enter your email address." };
  try {
    if (data.auth.canEmailLinks()) await data.auth.requestPasswordLink(parsed.data.email, await clientAddress(), after);
    return { ok: true, data: undefined };
  } catch (error) {
    if (error instanceof AppError) return { ok: false, message: error.message };
    console.error("Password link failed:", error instanceof Error ? error.name : "unknown error");
    return { ok: false, message: "Something went wrong. Try again in a few minutes." };
  }
}

export async function signOutAction(): Promise<void> {
  await data.auth.signOut();
  redirect("/login");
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
