import { Text, View } from "@react-pdf/renderer";
import { formatDate } from "@/lib/dates";
import { changeText } from "@/lib/report-text";
import type { ReportTexts, ServiceReportNumbers } from "@/types";
import { PdfTable } from "./PdfTable";
import { PdfText } from "./PdfText";
import { styles } from "./styles";

type CampusReportBodyProps = {
  numbers: ServiceReportNumbers;
  texts: ReportTexts;
  preparedByName: string;
  /** "Submitted 3 Jan 2027" or "Revised 5 Jan 2027". */
  version: string;
};

/** One service. Used on its own and inside the report for all campuses. */
export function CampusReportBody({ numbers, texts, preparedByName, version }: CampusReportBodyProps) {
  const { counts, workers, lessons, previous } = numbers;
  const served = workers.present + workers.late;
  const placeRow = ({ name, present, absent, excused }: ServiceReportNumbers["classes"][number]) => [name, present, absent, excused];
  const PLACE_COLUMNS = ["Present", "Absent", "Excused"];
  return (
    <View>
      <Text style={styles.strong}>
        {numbers.serviceName}, {formatDate(numbers.date, "long")}, {numbers.startTime}
      </Text>
      <Text style={styles.soft}>
        Prepared by {preparedByName}. {version}.
      </Text>
      <View style={styles.stats}>
        {[
          ["Children present", counts.present],
          ["First-timers", counts.firstTimers],
          ["Boys", counts.boys],
          ["Girls", counts.girls],
          ["Workers present", served],
        ].map(([label, value]) => (
          <View key={label} style={[styles.stat, { flexBasis: 80 }]} wrap={false}>
            <Text style={[styles.soft, styles.small]}>{label}</Text>
            <Text style={styles.statValue}>{value}</Text>
          </View>
        ))}
      </View>
      <Text style={{ marginTop: 8 }}>
        Children absent: {counts.absent}. Excused: {counts.excused}. Workers present on time: {workers.present}, late: {workers.late}, absent:{" "}
        {workers.absent}, excused: {workers.excused}.
      </Text>
      {previous ? (
        <PdfTable
          title={`Compared with ${numbers.serviceName} on ${formatDate(previous.date)}`}
          columns={["", "This service", "Change"]}
          rows={[
            ["Children present", counts.present, changeText(counts.present, previous.present)],
            ["First-timers", counts.firstTimers, changeText(counts.firstTimers, previous.firstTimers)],
            ["Workers present", served, changeText(served, previous.workersServed)],
          ]}
        />
      ) : null}
      {numbers.blocks.length > 0 ? <PdfTable title="By block" columns={["Block", ...PLACE_COLUMNS]} rows={numbers.blocks.map(placeRow)} /> : null}
      <PdfTable title="By class" columns={["Class", ...PLACE_COLUMNS]} rows={numbers.classes.map(placeRow)} />
      <PdfText
        title="Lesson taught"
        text={
          lessons
            .map(({ topic, biblePassage, className }) => `${topic}${biblePassage ? ` (${biblePassage})` : ""}${className ? `, ${className}` : ""}`)
            .join("\n") || "Not recorded"
        }
      />
      <PdfText title="Highlights" text={texts.highlights} />
      <PdfText title="Challenges" text={texts.challenges} />
      <PdfText title="Needs" text={texts.needs} />
      <PdfText title="Other remarks" text={texts.remarks} />
    </View>
  );
}
