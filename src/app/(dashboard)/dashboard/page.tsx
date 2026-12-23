import type { Metadata } from "next";
import Link from "next/link";
import { StatusDot } from "@/components/atoms/StatusDot";
import { EmptyState } from "@/components/molecules/EmptyState";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { requirePage } from "@/features/session";
import { formatDate, todayIn } from "@/lib/dates";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Home" };

export default async function DashboardPage() {
  const actor = await requirePage("staffArea.view");
  const campuses = await data.campuses.list(actor);
  const current = campuses.find((campus) => campus.id === actor.campusId);

  if (!current) {
    return (
      <ListPageTemplate title="All campuses" description="Choose a campus in the menu to work in it.">
        <ul className="divide-y rounded-xl border">
          {campuses.map((campus) => (
            <li key={campus.id} className="flex min-h-14 items-center justify-between gap-4 px-4 py-2">
              <span className="font-medium">{campus.name}</span>
              <StatusDot
                tone={!campus.active ? "neutral" : campus.setupComplete ? "success" : "warning"}
                label={!campus.active ? "Turned off" : campus.setupComplete ? "Ready" : "Needs block setup"}
              />
            </li>
          ))}
        </ul>
      </ListPageTemplate>
    );
  }

  return (
    <ListPageTemplate title={current.name} description={formatDate(todayIn(current.timezone), "long")}>
      {current.setupComplete ? (
        <EmptyState title="This campus is ready" description="Its classes and blocks are set up." />
      ) : (
        <EmptyState
          title="This campus is not set up yet"
          description="Put each class in a block before anyone can use this campus."
          action={
            can(actor, "setup.manage") ? (
              <Button asChild>
                <Link href="/setup">Set up blocks</Link>
              </Button>
            ) : undefined
          }
        />
      )}
    </ListPageTemplate>
  );
}
