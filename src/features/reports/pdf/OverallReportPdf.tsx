import { Document, Text, View } from "@react-pdf/renderer";
import { changeText, periodLabel, versionLabel } from "@/lib/report-text";
import type { OverallNumbers, OverallReport } from "@/types";
import { CampusReportBody } from "./CampusReportBody";
import { PdfPage } from "./PdfPage";
import { PdfTable } from "./PdfTable";
import { PdfText } from "./PdfText";
import { styles } from "./styles";

type OverallReportPdfProps = { report: OverallReport; numbers: OverallNumbers; submittedOn: string; generatedOn: string };

export function OverallReportPdf({ report, numbers, submittedOn, generatedOn }: OverallReportPdfProps) {
  const { previous } = numbers;
  const label = periodLabel(numbers.from, numbers.to);
  const totals = [
    { name: "Total attendance", value: numbers.attendance, before: previous?.attendance },
    { name: "First-timers", value: numbers.firstTimers, before: previous?.firstTimers },
    { name: "Workers present", value: numbers.workersServed, before: previous?.workersServed },
    { name: "Different children", value: numbers.differentChildren, before: undefined },
  ];
  return (
    <Document title={`Children's church report, all campuses, ${label}`} author="Citizens of Light Church" language="en">
      <PdfPage heading="All campuses" generatedOn={generatedOn}>
        <Text style={styles.title}>All campuses</Text>
        <Text style={styles.strong}>{label}</Text>
        <Text>
          {numbers.includedCount} of {numbers.campusCount} campuses are included.
        </Text>
        <Text style={styles.soft}>
          Prepared by {report.preparedByName}. {versionLabel(report.version, submittedOn)}.
        </Text>
        <View style={styles.stats}>
          {totals.map(({ name, value, before }) => (
            <View key={name} style={styles.stat} wrap={false}>
              <Text style={styles.soft}>{name}</Text>
              <Text style={styles.statValue}>{value}</Text>
              {before === undefined ? null : <Text style={[styles.soft, { fontSize: 8 }]}>{changeText(value, before)}</Text>}
            </View>
          ))}
        </View>
        <Text style={[styles.soft, { marginTop: 6, fontSize: 9 }]}>
          Attendance counts every service, so a child who came twice is counted twice.
          {previous ? ` Compared with ${periodLabel(previous.from, previous.to)}, when ${previous.campuses} campuses were included.` : ""}
        </Text>
        <PdfText title="Opening note" text={report.openingNote} />
        <PdfTable
          title="Campuses"
          columns={["Campus", "Attendance", "First-timers", "Workers", "Before"]}
          rows={numbers.campuses.map((item) =>
            item.submitted
              ? [item.name, item.attendance, item.firstTimers, item.workersServed, item.previousAttendance ?? "Not submitted"]
              : [item.name, "Not submitted", "", "", item.previousAttendance ?? "Not submitted"],
          )}
        />
        <PdfText title="Main highlights" text={report.highlights} />
        <PdfText title="Main challenges" text={report.challenges} />
        <PdfText title="Main needs" text={report.needs} />
        {numbers.campuses
          .filter((item) => item.submitted)
          .map((item) => (
            <View key={item.campusId} break>
              <Text style={styles.title}>{item.name}</Text>
              {item.services.length > 1 ? (
                <Text style={{ marginBottom: 10 }}>
                  {item.services.length} services. Total attendance: {item.attendance}. Different children: {item.differentChildren}.
                </Text>
              ) : null}
              {item.missingServices > 0 ? (
                <Text style={{ marginBottom: 10 }}>
                  Not submitted for {item.missingServices} other {item.missingServices === 1 ? "service" : "services"}, so not counted here.
                </Text>
              ) : null}
              {item.services.map((service, index) => (
                <View key={index} style={{ marginTop: index === 0 ? 0 : 24 }}>
                  <CampusReportBody
                    numbers={service.numbers}
                    texts={service}
                    preparedByName={service.preparedByName}
                    version={versionLabel(service.version, service.submittedOn)}
                  />
                </View>
              ))}
            </View>
          ))}
      </PdfPage>
    </Document>
  );
}
