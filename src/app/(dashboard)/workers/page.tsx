import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/molecules/EmptyState";
import { ShareLink } from "@/components/organisms/ShareLink";
import { WorkerList } from "@/components/organisms/WorkerList";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { publicAddress } from "@/features/kiosk/scan-address";
import { requireCampusPage } from "@/features/session";
import { deleteWorkerAction } from "@/features/workers/actions";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Workers" };

export default async function WorkersPage() {
  const actor = await requireCampusPage("workers.view");
  const canManage = can(actor, "workers.manage");
  const [workers, token] = await Promise.all([data.workers.list(actor), canManage ? data.workerLinks.create(actor) : null]);
  const address = token && (await publicAddress(`/worker-details/${token}`));
  return (
    <ListPageTemplate
      title="Workers"
      description="People who serve in children's church. Say where each one serves in the schedule of a service."
      action={
        canManage ? (
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/workers/new">Add worker</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/workers/import">Import</Link>
            </Button>
            {address ? (
              <ShareLink
                label="Link for workers"
                description="Workers find their name here and fill in their own details, without signing in. Each worker can do it once. It works for 30 days from today."
                address={address}
              />
            ) : null}
          </div>
        ) : undefined
      }
    >
      {workers.length === 0 ? (
        <EmptyState title="No workers yet" description="Add the people who serve in your campus." />
      ) : (
        <WorkerList key={actor.campusId} items={workers} deleteWorker={canManage ? deleteWorkerAction : undefined} />
      )}
    </ListPageTemplate>
  );
}
