import "server-only";
import { forbidden, notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { data } from "@/data";
import { AppError } from "@/lib/errors";
import { can, type Permission } from "@/lib/permissions";
import type { Actor, Id } from "@/types";

export const getActor = cache(async () => {
  // Without this, a build without the Supabase settings would save "not signed in" into every page.
  await connection();
  return data.auth.getActor();
});

/** Call first in every staff page. A layout check alone does not protect a page. */
export async function requirePage(permission: Permission): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect("/login");
  if (!can(actor, permission)) forbidden();
  return actor;
}

/** For pages about one campus. Sends a head admin on "All campuses" to choose one. */
export async function requireCampusPage(permission: Permission): Promise<Actor & { campusId: Id }> {
  const actor = await requirePage(permission);
  if (!actor.campusId) redirect("/choose-campus");
  return { ...actor, campusId: actor.campusId };
}

/** Turns "not found" and "forbidden" from a repository into the matching page. */
export async function loadOrStop<Result>(request: Promise<Result>): Promise<Result> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof AppError && error.code === "not_found") notFound();
    if (error instanceof AppError && error.code === "forbidden") forbidden();
    throw error;
  }
}
