import "server-only";
import { data } from "@/data";
import { can } from "@/lib/permissions";
import type { Actor, Id } from "@/types";

/** Only admins are offered accounts. */
export async function workerFormOptions(actor: Actor, workerId: Id | null) {
  const accounts = can(actor, "staff.manage") ? await data.workers.accountOptions(actor, workerId) : undefined;
  return { accounts: accounts?.map(({ id, name }) => ({ value: id, label: name })) };
}
