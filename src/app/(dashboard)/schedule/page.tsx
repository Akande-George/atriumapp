import type { Metadata } from "next";
import { StatusDot } from "@/components/atoms/StatusDot";
import { EmptyState } from "@/components/molecules/EmptyState";
import { RecordTable } from "@/components/organisms/RecordTable";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { data } from "@/data";
import { requireCampusPage } from "@/features/session";
import { formatDate } from "@/lib/dates";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Schedule" };

export default async function SchedulesPage() {
  const actor = await requireCampusPage("staffArea.view");
  const services = await data.schedules.list(actor);
  return (
    <ListPageTemplate title="Schedule" description="Who serves where at each service.">
      {services.length === 0 ? (
        <EmptyState
          title="No schedules yet"
          description={
            can(actor, "services.manage")
              ? "Add the service first, under \"Services\". It can be for a day that is still to come."
              : "A coordinator or admin adds a service, and its schedule appears here."
          }
        />
      ) : (
        <RecordTable
          titleLabel="Date"
          columns={[{ label: "Service" }, { label: "Team" }, { label: "Your duty" }, { label: "People", isNumber: true }]}
          rows={services.map((service) => {
            const people = service.people === 0 ? "Nobody yet" : service.people === 1 ? "1 person" : `${service.people} people`;
            return {
              key: service.id,
              href: `/schedule/${service.id}`,
              title: formatDate(service.date, "long"),
              cells: [`${service.name}, ${service.startTime}`, service.team ?? "Not set", service.mine ?? "None", service.people],
              summary: [service.name, service.startTime, service.team, people, service.mine && `You: ${service.mine}`].filter(Boolean).join(", "),
              status: <StatusDot tone={service.status === "open" ? "success" : "neutral"} label={service.status === "open" ? "Open" : "Closed"} />,
              download: `/files/schedules/${service.id}`,
            };
          })}
        />
      )}
    </ListPageTemplate>
  );
}
