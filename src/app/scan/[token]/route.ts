import { redirect } from "next/navigation";
import { data } from "@/data";

/** Opened by the QR code on a kiosk. The page explains what to do when the code was out of date. */
export async function GET(_request: Request, { params }: RouteContext<"/scan/[token]">): Promise<never> {
  await data.visits.start((await params).token);
  redirect("/scan");
}
