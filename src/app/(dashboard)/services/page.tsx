import type { Metadata } from "next";
import Link from "next/link";
import { StatusDot } from "@/components/atoms/StatusDot";
import { EmptyState } from "@/components/molecules/EmptyState";
import { ServiceControls } from "@/components/organisms/ServiceControls";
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
        <ul className="divide-y rounded-xl border">
          {services.map((service) => (
            <li key={service.id}>
              <Link
                href={`/services/${service.id}`}
                className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring"
              >
                <span>
                  <span className="block font-medium">{formatDate(service.date, "long")}</span>
                  <span className="block text-sm text-muted-foreground">
                    {service.name}, {service.startTime}
                  </span>
                </span>
                <span className="flex items-center gap-4">
                  <span className="text-sm tabular-nums">{service.present} present</span>
                  <StatusDot tone={service.status === "open" ? "success" : "neutral"} label={service.status === "open" ? "Open" : "Closed"} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </ListPageTemplate>
  );
}
