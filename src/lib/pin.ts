import "server-only";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const KEY_LENGTH = 32;
const COST = { N: 4096, r: 8, p: 1 };

export function hashPin(pin: string): string {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${scryptSync(pin, salt, KEY_LENGTH, COST).toString("base64url")}`;
}

export function verifyPin(pin: string, stored: string): boolean {
  const [salt, hash] = stored.split(".");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  const actual = scryptSync(pin, Buffer.from(salt, "base64url"), KEY_LENGTH, COST);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
