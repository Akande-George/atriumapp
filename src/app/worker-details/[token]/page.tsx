import type { Metadata } from "next";
import { connection } from "next/server";
import { WorkerDetailsHome } from "@/components/organisms/WorkerDetailsHome";
import { KioskTemplate } from "@/components/templates/KioskTemplate";
import { data } from "@/data";
import { linkFindNamesAction, linkSaveWorkerAction } from "@/features/workers/link-actions";

export const metadata: Metadata = { title: "Workers' details", robots: { index: false } };

/** For workers without signing in. It shows names only, never the details we hold. */
export default async function WorkerDetailsPage({ params }: PageProps<"/worker-details/[token]">) {
  await connection();
  const { token } = await params;
  const link = await data.workerLinks.open(token);
  if (!link) {
    return (
      <KioskTemplate>
        <h1 className="font-display text-5xl leading-none">This link no longer works</h1>
        <p className="mt-4 text-xl text-muted-foreground">Ask a leader for a new one.</p>
      </KioskTemplate>
    );
  }
  return (
    <KioskTemplate campusText={link.logoText}>
      <WorkerDetailsHome find={linkFindNamesAction.bind(null, token)} submit={linkSaveWorkerAction.bind(null, token)} />
    </KioskTemplate>
  );
}
