import { DetailList } from "@/components/molecules/DetailList";
import { PageSection } from "@/components/molecules/PageSection";
import { StatCard } from "@/components/molecules/StatCard";
import { ReportTable } from "@/components/organisms/ReportTable";
import { formatDate } from "@/lib/dates";
import { changeText } from "@/lib/report-text";
import type { ReportTexts, ServiceReportNumbers } from "@/types";

type ServiceReportViewProps = {
  numbers: ServiceReportNumbers;
  /** Left out while the words are still being written in the form. */
  texts?: ReportTexts;
};

export function ServiceReportView({ numbers, texts }: ServiceReportViewProps) {
  const { counts, workers, classes, blocks, lessons, previous } = numbers;
  const served = workers.present + workers.late;
  const placeTable = (label: string, places: ServiceReportNumbers["classes"]) => (
    <ReportTable
      columns={[{ label }, ...["Present", "Absent", "Excused"].map((name) => ({ label: name, isNumber: true }))]}
      rows={places.map(({ name, present, absent, excused }) => ({ key: name, cells: [name, present, absent, excused] }))}
      emptyText="No children were on the register."
    />
  );
  return (
    <>
      <PageSection title="Numbers" description={previous ? `Compared with ${formatDate(previous.date)}` : undefined}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <StatCard label="Children present" value={counts.present} note={previous ? changeText(counts.present, previous.present) : undefined} />
          <StatCard label="First-timers" value={counts.firstTimers} note={previous ? changeText(counts.firstTimers, previous.firstTimers) : undefined} />
          <StatCard label="Workers present" value={served} note={previous ? changeText(served, previous.workersServed) : undefined} />
        </div>
        <DetailList
          items={[
            { label: "Children", value: `${counts.absent} absent, ${counts.excused} excused` },
            { label: "Boys and girls", value: `${counts.boys} boys, ${counts.girls} girls` },
            { label: "Workers", value: `${workers.present} on time, ${workers.late} late, ${workers.absent} absent, ${workers.excused} excused` },
            {
              label: "Lesson taught",
              value:
                lessons
                  .map(({ topic, biblePassage, className }) => [topic, biblePassage, className].filter(Boolean).join(", "))
                  .join("\n") || "Not recorded",
            },
          ]}
        />
      </PageSection>
      {blocks.length > 0 ? <PageSection title="By block">{placeTable("Block", blocks)}</PageSection> : null}
      <PageSection title="By class">{placeTable("Class", classes)}</PageSection>
      {texts ? (
        <PageSection title="Remarks">
          <DetailList
            items={[
              { label: "Highlights", value: texts.highlights },
              { label: "Challenges", value: texts.challenges },
              { label: "Needs", value: texts.needs },
              { label: "Other remarks", value: texts.remarks },
            ]}
          />
        </PageSection>
      ) : null}
    </>
  );
}
