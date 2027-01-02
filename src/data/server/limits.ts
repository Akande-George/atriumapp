import { createHash } from "node:crypto";
import { isIP } from "node:net";
import type { Id } from "@/types";
import { AppError } from "@/lib/errors";
import type { DataStore, Transaction } from "./store";
import type { Rows } from "./tables";

/** Keys are hashed, so the table never holds a phone number. */
const hashed = (key: string) => createHash("sha256").update(key).digest("hex");

/** Marks a parent's phone, so phones can be limited together without stopping the kiosk itself. */
export const PHONE_DEVICE = "phone:";
/** A phone that opened the registration link. Counted apart, so the public link can never stop the phones at the door. */
export const LINK_DEVICE = `${PHONE_DEVICE}link:`;

/** Saves counts of wrong tries first, then reports the problem. A thrown error would undo the count. */
export async function writeCounted<Result>(store: DataStore, staffId: Id | null, run: (tx: Transaction) => Result | AppError): Promise<Result> {
  const result = await store.write(staffId, (tx) => {
    const outcome = run(tx);
    return outcome instanceof AppError ? { problem: { code: outcome.code, message: outcome.message } } : { value: outcome };
  });
  if ("problem" in result && result.problem) throw new AppError(result.problem.code, result.problem.message);
  return (result as { value: Result }).value;
}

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

/**
 * One name for one device or network. A single connection can have millions of IPv6 addresses that share their first half,
 * so only that half counts. Anything that is not an address shares one name, so leaving it out does not avoid the limit.
 */
export function clientKey(address: string | null): string {
  const kind = address ? isIP(address) : 0;
  if (kind === 4) return address!;
  if (kind !== 6) return "unknown";
  // Written in full: "::" stands for as many zero groups as are missing. A URL turns every spelling into one.
  const [start, end] = new URL(`http://[${address!.split("%")[0]}]`).hostname.slice(1, -1).split("::");
  const [left, right] = [start, end].map((part) => (part ? part.split(":") : []));
  const groups = end === undefined ? left : [...left, ...Array<string>(8 - left.length - right.length).fill("0"), ...right];
  if (groups.slice(0, 5).every((group) => group === "0") && groups[5] === "ffff") {
    // An ordinary IPv4 address in IPv6 clothes.
    return groups.slice(6).flatMap((group) => [parseInt(group, 16) >> 8, parseInt(group, 16) & 255]).join(".");
  }
  return groups.slice(0, 4).join(":");
}
