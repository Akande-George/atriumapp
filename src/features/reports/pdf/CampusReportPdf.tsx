import { Document, Text } from "@react-pdf/renderer";
import type { SubmittedServiceReport } from "@/data/contracts";
import { versionLabel } from "@/lib/report-text";
import { CampusReportBody } from "./CampusReportBody";
import { PdfPage } from "./PdfPage";
import { styles } from "./styles";

type CampusReportPdfProps = { report: SubmittedServiceReport; submittedOn: string; generatedOn: string };

export function CampusReportPdf({ report, submittedOn, generatedOn }: CampusReportPdfProps) {
  const { numbers, version, preparedByName } = report;
  return (
    <Document title={`Children's church report, ${numbers.campusName}, ${numbers.date}`} author="Citizens of Light Church" language="en">
      <PdfPage heading={numbers.logoText} generatedOn={generatedOn}>
        <Text style={styles.title}>{numbers.campusName}</Text>
        <CampusReportBody numbers={numbers} texts={report} preparedByName={preparedByName} version={versionLabel(version, submittedOn)} />
      </PdfPage>
    </Document>
  );
}
