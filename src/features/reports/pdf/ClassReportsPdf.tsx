import { Document, Text, View } from "@react-pdf/renderer";
import type { ClassReportSheet } from "@/data/contracts";
import { formatDate, todayIn } from "@/lib/dates";
import { CLASS_REPORT_FIELDS, countAndNames } from "@/lib/report-text";
import { PdfPage } from "./PdfPage";
import { styles } from "./styles";

type ClassReportsPdfProps = { sheets: ClassReportSheet[]; generatedOn: string };

/** Follows the paper service report, in the same order. One class to a page. It names children, so it is not for posting in a group. */
export function ClassReportsPdf({ sheets, generatedOn }: ClassReportsPdfProps) {
  const [{ campusName, service }] = sheets;
  return (
    <Document title={`Class reports, ${campusName}, ${service.date}`} author="Citizens of Light Church" language="en">
      {sheets.map((sheet) => {
        const { report } = sheet;
        const before = [
          ["Day of service", formatDate(service.date, "long").split(" ")[0].replace(",", "")],
          ["Date and service", `${formatDate(service.date)}, ${service.name}, ${service.startTime}`],
          ["Class", sheet.schoolClass.name],
          ["Children in attendance", String(sheet.present.length + sheet.presentNotNamed)],
        ];
        const after = [
          ["Children present", countAndNames(sheet.present, sheet.presentNotNamed)],
          ["Children absent", countAndNames(sheet.absent) + (sheet.notMarked > 0 ? `. Not marked yet: ${sheet.notMarked}` : "")],
          ["First-timers", countAndNames(sheet.firstTimers)],
          ["Workers on duty", sheet.workers.join(", ") || "Nobody on the schedule"],
        ];
        const line = ([label, value]: string[]) => (
          <View key={label} style={[styles.row, { paddingVertical: 5 }]} wrap={value.length > 600}>
            <Text style={[styles.cell, styles.strong]}>{label}</Text>
            <Text style={[styles.cell, styles.first]}>{value.normalize("NFC")}</Text>
          </View>
        );
        return (
          <PdfPage key={sheet.schoolClass.id} heading={campusName} generatedOn={generatedOn}>
            <Text style={styles.title}>Service report</Text>
            {before.map(line)}
            {CLASS_REPORT_FIELDS.map(({ key, label }) => line([label, report?.[key] ?? "None"]))}
            {after.map(line)}
            <View style={{ flexDirection: "row", gap: 24, marginTop: 36 }} wrap={false}>
              <Text style={{ flex: 1 }}>
                <Text style={styles.strong}>Name: </Text>
                {report ? `${report.savedByName}, ${formatDate(todayIn(sheet.timezone, new Date(report.savedAt)))}` : ""}
              </Text>
              <View style={{ flex: 1, borderBottomWidth: 1 }}>
                <Text style={styles.strong}>Signature:</Text>
              </View>
            </View>
            <Text style={[styles.soft, styles.small, { marginTop: 16 }]}>
              This page names children. Share it only with the people who look after them.
            </Text>
          </PdfPage>
        );
      })}
    </Document>
  );
}
