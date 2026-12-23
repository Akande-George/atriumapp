import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/molecules/EmptyState";
import { WorkerList } from "@/components/organisms/WorkerList";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { requireCampusPage } from "@/features/session";

export const metadata: Metadata = { title: "Workers" };

export default async function WorkersPage() {
  const actor = await requireCampusPage("workers.manage");
  const [workers, layout] = await Promise.all([data.workers.list(actor), data.setup.getLayout(actor)]);
  const blocks = layout.blocks.filter((block) => actor.role !== "coordinator" || actor.blockIds.includes(block.id));
  return (
    <ListPageTemplate
      title="Workers"
      description="People who serve in children's church. Attendance is marked inside each service."
      action={
        <Button asChild>
          <Link href="/workers/new">Add worker</Link>
        </Button>
      }
    >
      {workers.length === 0 ? (
        <EmptyState title="No workers yet" description="Add the people who serve in your classes." />
      ) : (
        <WorkerList key={actor.campusId} items={workers} blocks={blocks} />
      )}
    </ListPageTemplate>
  );
}
