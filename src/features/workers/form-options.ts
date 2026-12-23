import "server-only";
import { data } from "@/data";
import { can } from "@/lib/permissions";
import type { Actor, Id } from "@/types";

/** Coordinators are offered only their own classes, and only admins are offered accounts. */
export async function workerFormOptions(actor: Actor, workerId: Id | null) {
  const [classes, accounts] = await Promise.all([
    data.classes.list(),
    can(actor, "staff.manage") ? data.workers.accountOptions(actor, workerId) : undefined,
  ]);
  return {
    classes: classes
      .filter((item) => actor.role !== "coordinator" || actor.classIds.includes(item.id))
      .map(({ id, name }) => ({ value: id, label: name })),
    accounts: accounts?.map(({ id, name }) => ({ value: id, label: name })),
  };
}
