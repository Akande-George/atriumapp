import "server-only";
import { data } from "@/data";
import type { Actor } from "@/types";

/** Coordinators plan only for the classes in their own blocks. */
export async function seriesClassOptions(actor: Actor) {
  const classes = await data.classes.list();
  return classes
    .filter((item) => actor.role !== "coordinator" || actor.classIds.includes(item.id))
    .map(({ id, name }) => ({ value: id, label: name }));
}
