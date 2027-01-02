import "server-only";
import { headers } from "next/headers";
import { localAddresses } from "@/lib/local-network";

/** A full address a phone can open. A phone cannot open "localhost", so while developing it gets this computer's Wi-Fi address. */
export async function publicAddress(path: string): Promise<string> {
  const sent = await headers();
  const url = new URL(`${sent.get("x-forwarded-proto")?.split(",")[0] ?? "http"}://${sent.get("host") ?? "localhost"}`);
  if (process.env.NODE_ENV === "development" && ["localhost", "127.0.0.1"].includes(url.hostname)) {
    url.hostname = localAddresses()[0] ?? url.hostname;
  }
  return new URL(path, url).href;
}

export const scanAddress = (token: string): Promise<string> => publicAddress(`/scan/${token}`);
