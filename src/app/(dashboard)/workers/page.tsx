import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/molecules/EmptyState";
import { WorkerList } from "@/components/organisms/WorkerList";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { requireCampusPage } from "@/features/session";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Workers" };

export default async function WorkersPage() {
  const actor = await requireCampusPage("workers.view");
  const workers = await data.workers.list(actor);
  return (
    <ListPageTemplate
      title="Workers"
      description="People who serve in children's church. Say where each one serves in the schedule of a service."
      action={
        can(actor, "workers.manage") ? (
          <Button asChild>
            <Link href="/workers/new">Add worker</Link>
          </Button>
        ) : undefined
      }
    >
      {workers.length === 0 ? (
        <EmptyState title="No workers yet" description="Add the people who serve in your campus." />
      ) : (
        <WorkerList key={actor.campusId} items={workers} />
      )}
    </ListPageTemplate>
  );
}
