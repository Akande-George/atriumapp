import "server-only";
import { data } from "@/data";
import type { Actor, Id } from "@/types";

/** A null campus means the announcement can go to one, several or all campuses. */
export async function announcementFormOptions(actor: Actor, campusId: Id | null) {
  const [classes, campuses, layout] = await Promise.all([
    data.classes.list(),
    campusId === null ? data.campuses.list(actor) : [],
    campusId === null || actor.campusId === null ? null : data.setup.getLayout(actor),
  ]);
  return {
    campuses: campusId === null ? campuses.filter((item) => item.active).map(({ id, name }) => ({ value: id, label: name })) : undefined,
    classes: classes.map(({ id, name }) => ({ value: id, label: name })),
    // With one block, "all workers" already says the same thing.
    blocks: layout && layout.blocks.length > 1 ? layout.blocks.map(({ id, name }) => ({ value: id, label: name })) : [],
  };
}
