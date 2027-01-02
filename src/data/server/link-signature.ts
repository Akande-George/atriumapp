import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { sessionKey } from "./auth";

const LENGTH = 16;
const mac = (purpose: string, text: string): Buffer => {
  const key = createHmac("sha256", sessionKey()).update(purpose).digest();
  return createHmac("sha256", key).update(text).digest().subarray(0, LENGTH);
};

/** For public links. A signature for one purpose never works for another. */
export const signLink = (purpose: string, text: string): string => mac(purpose, text).toString("base64url");

export function isSignedLink(purpose: string, text: string, signature: string | undefined): boolean {
  const given = Buffer.from(signature ?? "", "base64url");
  return given.length === LENGTH && timingSafeEqual(given, mac(purpose, text));
}
