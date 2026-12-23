import type { Metadata } from "next";
import Link from "next/link";
import { StatusDot } from "@/components/atoms/StatusDot";
import { PageSection } from "@/components/molecules/PageSection";
import { PagedItems } from "@/components/molecules/PagedItems";
import { ReportFilters } from "@/components/organisms/ReportFilters";
import { StartReport } from "@/components/organisms/StartReport";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { startOverallReportAction } from "@/features/reports/actions";
import { periodSchema } from "@/features/reports/schemas";
import { requirePage } from "@/features/session";
import { addDays, formatDate, mondayOf, todayIn } from "@/lib/dates";
import { isWeek, periodLabel } from "@/lib/report-text";

export const metadata: Metadata = { title: "Overall report" };

export default async function OverallReportsPage({ searchParams }: PageProps<"/reports/overall">) {
  const actor = await requirePage("reports.overall");
  const query = await searchParams;
  const thisMonday = mondayOf(todayIn("Africa/Lagos"));
  const asked = periodSchema.safeParse({ from: query.from, to: query.to });
  // Reports are written after Sunday, so last week comes first.
  const { from, to } = asked.success ? asked.data : { from: addDays(thisMonday, -7), to: addDays(thisMonday, -1) };
  const [submissions, reports] = await Promise.all([data.overallReports.submissions(actor, { from, to }), data.overallReports.list(actor)]);
  const existing = reports.find((item) => item.from === from && item.to === to);
  const submitted = submissions.filter((item) => item.services.some((service) => service.report === "submitted")).length;
  const weekLink = (days: number) => `/reports/overall?from=${addDays(from, days)}&to=${addDays(to, days)}`;

  return (
    <DetailPageTemplate back={{ href: "/reports", label: "Reports" }} title="Overall report" summary={<p>{periodLabel(from, to)}</p>}>
      <div className="grid gap-4">
        {isWeek(from, to) ? (
          <nav aria-label="Week" className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={weekLink(-7)}>Week before</Link>
            </Button>
            {from < thisMonday ? (
              <Button asChild variant="outline">
                <Link href={weekLink(7)}>Week after</Link>
              </Button>
            ) : null}
          </nav>
        ) : null}
        <ReportFilters key={`${from}${to}`} action="/reports/overall" from={from} to={to} />
        {!asked.success && query.from ? <p role="status">Those dates did not work, so last week is shown.</p> : null}
      </div>
      <PageSection title="Who has submitted" description={`${submitted} of ${submissions.length} campuses`}>
        <PagedItems key={from} className="divide-y rounded-xl border">
          {submissions.map((campus) => (
            <li key={campus.campusId} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 px-4 py-3">
              <span className="font-medium">{campus.name}</span>
              <ul className="grid gap-1 text-sm">
                {campus.services.length === 0 ? (
                  <li>
                    <StatusDot tone="warning" label="Not submitted, no service recorded" />
                  </li>
                ) : (
                  campus.services.map((service) => (
                    <li key={service.serviceId} className="flex flex-wrap items-center gap-x-3">
                      <span className="text-muted-foreground">
                        {formatDate(service.date, "day")}, {service.name}
                      </span>
                      <StatusDot
                        tone={service.report === "submitted" ? "success" : "warning"}
                        label={
                          service.report === "submitted"
                            ? service.version > 1
                              ? "Submitted, revised"
                              : "Submitted"
                            : service.report === "draft"
                              ? "Not submitted, draft started"
                              : service.isOpen
                                ? "Not submitted, service still open"
                                : "Not submitted"
                        }
                      />
                    </li>
                  ))
                )}
              </ul>
            </li>
          ))}
        </PagedItems>
        {existing ? (
          <Button asChild className="w-fit">
            <Link href={`/reports/overall/${existing.id}`}>{existing.status === "draft" ? "Continue the draft" : "Open the report"}</Link>
          </Button>
        ) : (
          <StartReport from={from} to={to} label="Start the overall report" start={startOverallReportAction} />
        )}
      </PageSection>
      <PageSection title="All overall reports">
        {reports.length === 0 ? (
          <p className="text-muted-foreground">None yet.</p>
        ) : (
          <PagedItems className="divide-y rounded-xl border">
            {reports.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/reports/overall/${item.id}`}
                  className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring"
                >
                  <span className="font-medium">
                    {periodLabel(item.from, item.to)}
                    {item.version > 1 ? `, version ${item.version}` : ""}
                  </span>
                  <StatusDot
                    tone={item.status === "draft" ? "warning" : "success"}
                    label={item.status === "draft" ? "Draft" : item.version > 1 ? "Revised" : "Finished"}
                  />
                </Link>
              </li>
            ))}
          </PagedItems>
        )}
      </PageSection>
    </DetailPageTemplate>
  );
}
