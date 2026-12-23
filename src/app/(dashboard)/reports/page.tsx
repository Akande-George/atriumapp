import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { StatusDot } from "@/components/atoms/StatusDot";
import { ExportButton } from "@/components/molecules/ExportButton";
import { PageSection } from "@/components/molecules/PageSection";
import { PrintButton } from "@/components/molecules/PrintButton";
import { StatCard } from "@/components/molecules/StatCard";
import { CampusTotalsTable } from "@/components/organisms/CampusTotalsTable";
import { ReportFilters } from "@/components/organisms/ReportFilters";
import { ReportTable } from "@/components/organisms/ReportTable";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import type { AttendanceReport, ReportView } from "@/data/contracts";
import { exportReportAction } from "@/features/reports/actions";
import { REPORT_VIEWS, reportFilterSchema } from "@/features/reports/schemas";
import { requirePage } from "@/features/session";
import { addDays, formatDate, todayIn } from "@/lib/dates";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Reports" };

const VIEW_LABELS: Record<ReportView, string> = {
  services: "Services",
  children: "Child attendance",
  workers: "Worker attendance",
  "first-timers": "First-timers",
  absentees: "Absentees",
};
const numbers = (...labels: string[]) => labels.map((label) => ({ label, isNumber: true }));
const percent = (value: number | null) => (value === null ? "None yet" : `${value}%`);

function tableFor(view: ReportView, report: AttendanceReport): { columns: { label: string; isNumber?: boolean }[]; rows: { key: string; cells: ReactNode[] }[] } {
  switch (view) {
    case "services":
      return {
        columns: [{ label: "Service" }, ...numbers("Present", "Absent", "Excused", "Boys", "Girls", "First-timers", "Workers"), { label: "Report" }],
        rows: report.services.map(({ id, date, name, counts, workers, report: status }) => ({
          key: id,
          cells: [
            `${formatDate(date)}, ${name}`,
            counts.present,
            counts.absent,
            counts.excused,
            counts.boys,
            counts.girls,
            counts.firstTimers,
            workers.served,
            <Link
              key="report"
              href={`/services/${id}/report`}
              aria-label={`Report for ${name}, ${formatDate(date)}`}
              className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
            >
              <StatusDot
                tone={status === "submitted" ? "success" : status === "draft" ? "warning" : "neutral"}
                label={status === "submitted" ? "Submitted" : status === "draft" ? "Draft" : "Not started"}
              />
            </Link>,
          ],
        })),
      };
    case "children":
      return {
        columns: [{ label: "Child" }, { label: "Class" }, ...numbers("Present", "Absent", "Excused", "Attendance")],
        rows: report.children.map((item) => ({
          key: item.childId,
          cells: [item.name, item.className, item.present, item.absent, item.excused, percent(item.percentage)],
        })),
      };
    case "workers":
      return {
        columns: [{ label: "Worker" }, { label: "Role" }, ...numbers("Present", "Late", "Absent", "Excused", "Attendance")],
        rows: report.workers.map((item) => ({
          key: item.workerId,
          cells: [item.name, item.roleTitle, item.present, item.late, item.absent, item.excused, percent(item.percentage)],
        })),
      };
    case "first-timers":
      return {
        columns: [{ label: "Child" }, { label: "Class" }, { label: "Service" }],
        rows: report.firstTimers.map((item) => ({
          key: item.childId,
          cells: [item.name, item.className, `${formatDate(item.date)}, ${item.serviceName}`],
        })),
      };
    case "absentees":
      return {
        columns: [{ label: "Child" }, { label: "Class" }, ...numbers("Absences"), { label: "Last present" }],
        rows: report.absentees.map((item) => ({
          key: item.childId,
          cells: [item.name, item.className, item.absences, item.lastPresent ? formatDate(item.lastPresent) : "Not in these dates"],
        })),
      };
  }
}

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const actor = await requirePage("reports.view");
  const [query, campus] = await Promise.all([searchParams, actor.campusId ? data.campuses.get(actor, actor.campusId) : null]);
  const today = todayIn(campus?.timezone ?? "Africa/Lagos");
  const asked = reportFilterSchema.safeParse({ from: query.from, to: query.to, blockId: query.block, classId: query.class });
  // Eight weeks is enough to see a pattern.
  const filter = asked.success ? asked.data : { from: addDays(today, -55), to: today, blockId: null, classId: null };
  const { from, to } = filter;
  const period = `${formatDate(from)} to ${formatDate(to)}`;
  const problem = !asked.success && query.from ? "Those dates did not work, so the last eight weeks are shown." : null;

  if (!campus) {
    return (
      <ListPageTemplate
        title="Reports"
        description={`All campuses, ${period}`}
        action={
          <Button asChild>
            <Link href="/reports/overall">Overall report</Link>
          </Button>
        }
      >
        <ReportFilters action="/reports" from={from} to={to} />
        {problem ? <p role="status">{problem}</p> : null}
        <CampusTotalsTable campuses={await data.reports.campusTotals(actor, { from, to })} />
      </ListPageTemplate>
    );
  }

  const view = REPORT_VIEWS.find((item) => item === query.view) ?? "services";
  const report = await data.reports.attendance(actor, filter);
  const link = (next: ReportView) =>
    `/reports?${new URLSearchParams({ from, to, view: next, ...(filter.blockId ? { block: filter.blockId } : {}), ...(filter.classId ? { class: filter.classId } : {}) })}`;
  const place = [...report.blocks.filter((item) => item.id === filter.blockId), ...report.classes.filter((item) => item.id === filter.classId)];
  const { totals, workerTotals, differentChildren, services } = report;

  return (
    <ListPageTemplate
      title="Reports"
      description={[campus.name, period, ...place.map((item) => item.name)].join(", ")}
      action={
        <div className="flex flex-wrap gap-3">
          {can(actor, "data.export") ? (
            <ExportButton input={{ filter, view }} fileName={`atrium-${view}-${from}-to-${to}.csv`} exportCsv={exportReportAction} />
          ) : null}
          <PrintButton />
        </div>
      }
    >
      <ReportFilters
        // New dates in the address give the boxes new starting values.
        key={`${from}${to}${filter.blockId}${filter.classId}`}
        action="/reports"
        view={view}
        from={from}
        to={to}
        blockId={filter.blockId}
        classId={filter.classId}
        blocks={report.blocks.map(({ id, name }) => ({ value: id, label: name }))}
        classes={report.classes.map(({ id, name }) => ({ value: id, label: name }))}
      />
      {problem ? <p role="status">{problem}</p> : null}
      <div role="group" aria-label="Totals" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Total attendance" value={totals.present} note={services.length === 1 ? "1 closed service" : `${services.length} closed services`} />
        <StatCard label="Different children" value={differentChildren} note="Each child counted once" />
        <StatCard label="First-timers" value={totals.firstTimers} />
        <StatCard label="Workers present" value={workerTotals.served} note="All services together" />
      </div>
      <nav aria-label="Report" className="flex flex-wrap gap-2 print:hidden">
        {REPORT_VIEWS.map((item) => (
          <Button key={item} asChild variant={item === view ? "secondary" : "ghost"}>
            <Link href={link(item)} aria-current={item === view ? "page" : undefined}>
              {VIEW_LABELS[item]}
            </Link>
          </Button>
        ))}
      </nav>
      <PageSection
        title={VIEW_LABELS[view]}
        description={["children", "workers", "absentees"].includes(view) ? "Counted by day. Coming to any service counts for that day." : undefined}
      >
        <ReportTable key={link(view)} {...tableFor(view, report)} />
      </PageSection>
    </ListPageTemplate>
  );
}
