import "server-only";
import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { getActor as getStaff } from "@/features/session";
import type { ActionResult } from "@/lib/action-result";
import { AppError } from "@/lib/errors";
import { can, type Permission } from "@/lib/permissions";
import type { Actor } from "@/types";

type CheckedOptions<Schema extends z.ZodType, Data> = {
  schema: Schema;
  input: unknown;
  /** False when nothing on the page changes, so it is not loaded again. */
  changesPage?: boolean;
  run: (input: z.output<Schema>) => Promise<Data>;
};
type ActionOptions<Schema extends z.ZodType, Data> = Omit<CheckedOptions<Schema, Data>, "run"> & {
  permission: Permission;
  /** Who is asking, when it is not a signed-in member of staff. */
  getActor?: () => Promise<Actor | null>;
  signedOutMessage?: string;
  run: (actor: Actor, input: z.output<Schema>) => Promise<Data>;
};

/** Checks who is asking, what they may do and what they sent, in that order, before any change. */
export async function runAction<Schema extends z.ZodType, Data>({
  permission,
  getActor = getStaff,
  signedOutMessage = "You have been signed out. Sign in and try again.",
  run,
  ...options
}: ActionOptions<Schema, Data>): Promise<ActionResult<Data>> {
  const actor = await getActor();
  if (!actor) return { ok: false, message: signedOutMessage };
  if (!can(actor, permission)) return { ok: false, message: "You do not have permission to do that." };
  return runChecked({ ...options, run: (input) => run(actor, input) });
}

/** Checks only what was sent. Use it alone just for a public link, where the repository checks who is asking. */
export async function runChecked<Schema extends z.ZodType, Data>({
  schema,
  input,
  changesPage = true,
  run,
}: CheckedOptions<Schema, Data>): Promise<ActionResult<Data>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const { fieldErrors, formErrors } = z.flattenError(parsed.error);
    return {
      ok: false,
      message: formErrors[0] ?? "Check the details and try again.",
      fieldErrors: fieldErrors as Record<string, string[] | undefined>,
    };
  }

  try {
    const result = await run(parsed.data);
    if (changesPage) refresh();
    return { ok: true, data: result };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof AppError) return { ok: false, message: error.message };
    // Only the kind of error is logged, because messages could hold personal details.
    console.error("Action failed:", error instanceof Error ? error.name : "unknown error");
    return { ok: false, message: "Something went wrong. Try again." };
  }
}
