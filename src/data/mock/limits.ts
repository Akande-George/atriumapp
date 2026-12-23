import { createHash } from "node:crypto";
import type { Id } from "@/types";
import type { Transaction } from "./store";
import type { Rows } from "./tables";

/** Keys are hashed, so the table never holds a phone number. */
const hashed = (key: string) => createHash("sha256").update(key).digest("hex");

/** Marks a parent's phone, so phones can be limited together without stopping the kiosk itself. */
export const PHONE_DEVICE = "phone:";

/** How many tries this key has used in its current window. */
export function triesUsed(rows: Rows, key: string, now: Date): number {
  const row = rows.rate_limits.find((item) => item.key === hashed(key));
  return row && row.endsAt > now.toISOString() ? row.count : 0;
}

/** Wrong family PINs for one phone number in a day, whether or not the number is known. */
export const dailyLoginKey = (campusId: Id, phone: string) => `login-day:${campusId}:${phone}`;

/** The same limit for one family, because several phone numbers can reach it. */
export const dailyFamilyKey = (familyId: Id) => `login-day-family:${familyId}`;

export function clearTries(tx: Transaction, key: string): void {
  const row = tx.rows.rate_limits.find((item) => item.key === hashed(key));
  if (row) tx.remove("rate_limits", row.id);
}

/** Adds a try and returns the new total. The window starts at the first try. */
export function addTry(tx: Transaction, key: string, windowMinutes: number): number {
  const now = tx.now.toISOString();
  for (const row of tx.rows.rate_limits.filter((item) => item.endsAt <= now)) tx.remove("rate_limits", row.id);
  const row = tx.rows.rate_limits.find((item) => item.key === hashed(key));
  if (row) return tx.update("rate_limits", row.id, { count: row.count + 1 }).count;
  const endsAt = new Date(tx.now.getTime() + windowMinutes * 60_000).toISOString();
  return tx.insert("rate_limits", { key: hashed(key), count: 1, endsAt }).count;
}
