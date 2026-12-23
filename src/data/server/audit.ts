import type { Actor, AuditAction, Id } from "@/types";
import type { Transaction } from "./store";

/** The detail text must never hold names, phone numbers, PINs or care details. */
export function audit(
  tx: Transaction,
  actor: Actor,
  action: AuditAction,
  entry: { campusId: Id | null; entityId: Id | null; detail: string },
): void {
  tx.insert("audit_logs", { ...entry, action, actorName: actor.name, actorRole: actor.role });
}
