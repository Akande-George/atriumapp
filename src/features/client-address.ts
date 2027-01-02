import "server-only";
import { headers } from "next/headers";

/**
 * Vercel sets its own header, which a browser cannot. Elsewhere the last entry is the one the nearest proxy added,
 * so the app must sit behind a proxy that writes it.
 */
export async function clientAddress(): Promise<string | null> {
  const sent = await headers();
  const list = sent.get(process.env.VERCEL ? "x-vercel-forwarded-for" : "x-forwarded-for");
  return list?.split(",").at(-1)?.trim() || null;
}
