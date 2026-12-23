import { StatusDot } from "@/components/atoms/StatusDot";
import { DetailList } from "@/components/molecules/DetailList";
import { PageSection } from "@/components/molecules/PageSection";
import { StatCard } from "@/components/molecules/StatCard";
import { ReportTable } from "@/components/organisms/ReportTable";
import { formatDate } from "@/lib/dates";
import { changeText, periodLabel, versionLabel } from "@/lib/report-text";
import type { OverallNumbers, OverallReportTexts } from "@/types";

type OverallReportViewProps = {
  numbers: OverallNumbers;
  /** Left out while the words are still being written in the form. */
  texts?: OverallReportTexts;
};

export function OverallReportView({ numbers, texts }: OverallReportViewProps) {
  const { previous } = numbers;
  const change = (now: number, before: number | undefined) => (before === undefined ? undefined : changeText(now, before));
  const included = numbers.campuses.filter((item) => item.submitted);
  return (
    <>
      <PageSection
        title="Totals"
        description={`${numbers.includedCount} of ${numbers.campusCount} campuses are included.${
          previous ? ` Compared with ${periodLabel(previous.from, previous.to)}, when ${previous.campuses} were included.` : ""
        }`}
      >
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Total attendance" value={numbers.attendance} note={change(numbers.attendance, previous?.attendance)} />
          <StatCard label="First-timers" value={numbers.firstTimers} note={change(numbers.firstTimers, previous?.firstTimers)} />
          <StatCard label="Workers present" value={numbers.workersServed} note={change(numbers.workersServed, previous?.workersServed)} />
          <StatCard label="Different children" value={numbers.differentChildren} note="Each child counted once" />
        </div>
      </PageSection>
      {texts ? (
        <PageSection title="Summary">
          <DetailList
            items={[
              { label: "Opening note", value: texts.openingNote },
              { label: "Main highlights", value: texts.highlights },
              { label: "Main challenges", value: texts.challenges },
              { label: "Main needs", value: texts.needs },
            ]}
          />
        </PageSection>
      ) : null}
      <PageSection title="Campuses">
        <ReportTable
          columns={[
            { label: "Campus" },
            { label: "Attendance", isNumber: true },
            { label: "First-timers", isNumber: true },
            { label: "Workers", isNumber: true },
            { label: "Period before", isNumber: true },
          ]}
          rows={numbers.campuses.map((item) => ({
            key: item.campusId,
            cells: item.submitted
              ? [item.name, item.attendance, item.firstTimers, item.workersServed, item.previousAttendance ?? "Not submitted"]
              : [item.name, <StatusDot key="status" tone="warning" label="Not submitted" />, "", "", item.previousAttendance ?? "Not submitted"],
          }))}
        />
      </PageSection>
      {included.map((campus) => (
        <PageSection
          key={campus.campusId}
          title={campus.name}
          description={[
            campus.services.length > 1 && `Total attendance ${campus.attendance}, ${campus.differentChildren} different children.`,
            campus.missingServices > 0 && `Not submitted for ${campus.missingServices} more, so not counted.`,
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <ReportTable
            columns={[
              { label: "Service" },
              { label: "Present", isNumber: true },
              { label: "First-timers", isNumber: true },
              { label: "Workers", isNumber: true },
              { label: "Report" },
            ]}
            rows={campus.services.map(({ numbers: service, version, submittedOn }, index) => ({
              key: String(index),
              cells: [
                `${formatDate(service.date)}, ${service.serviceName}`,
                service.counts.present,
                service.counts.firstTimers,
                service.workers.present + service.workers.late,
                versionLabel(version, submittedOn),
              ],
            }))}
          />
        </PageSection>
      ))}
    </>
  );
}
