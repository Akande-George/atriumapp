import type { Metadata } from "next";
import { StatusDot } from "@/components/atoms/StatusDot";
import { EmptyState } from "@/components/molecules/EmptyState";
import { ServiceControls } from "@/components/organisms/ServiceControls";
import { RecordTable } from "@/components/organisms/RecordTable";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { data } from "@/data";
import { createServiceAction } from "@/features/services/actions";
import { requireCampusPage } from "@/features/session";
import { formatDate, todayIn } from "@/lib/dates";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Services" };

export default async function ServicesPage() {
  const actor = await requireCampusPage("services.view");
  const [campus, services] = await Promise.all([data.campuses.get(actor, actor.campusId), data.services.list(actor)]);
  const today = todayIn(campus.timezone);
  // Suggests the first service of the last service day that has not been opened today yet.
  const usedToday = services.filter((item) => item.date === today).map((item) => item.name);
  const lastDay = services.find((item) => item.date < today)?.date;
  const next = services.filter((item) => item.date === lastDay && !usedToday.includes(item.name)).at(-1);

  return (
    <ListPageTemplate
      title="Services"
      action={
        can(actor, "services.manage") && campus.setupComplete ? (
          <ServiceControls
            mode="new"
            create={createServiceAction}
            initial={{ name: next?.name ?? (usedToday.length > 0 ? "" : "Sunday service"), date: today, startTime: next?.startTime ?? "09:00" }}
          />
        ) : undefined
      }
    >
      {services.length === 0 ? (
        <EmptyState title="No services yet" description="A coordinator or admin opens a service, and its register appears here." />
      ) : (
        <RecordTable
          titleLabel="Date"
          columns={[{ label: "Service" }, { label: "Starts" }, { label: "Children present", isNumber: true }]}
          rows={services.map((service) => ({
            key: service.id,
            href: `/services/${service.id}`,
            title: formatDate(service.date, "long"),
            cells: [service.name, service.startTime, service.present],
            summary: `${service.name}, ${service.startTime}. ${service.present} present`,
            status: <StatusDot tone={service.status === "open" ? "success" : "neutral"} label={service.status === "open" ? "Open" : "Closed"} />,
          }))}
        />
      )}
    </ListPageTemplate>
  );
}
