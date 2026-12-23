import { networkInterfaces } from "node:os";

/** This computer's addresses on the Wi-Fi or cable, for trying the app on a phone while developing. */
export function localAddresses(): string[] {
  return Object.values(networkInterfaces())
    .flatMap((list) => list ?? [])
    .filter((item) => item.family === "IPv4" && !item.internal && !item.address.startsWith("169.254."))
    .map((item) => item.address);
}
