import { Page, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { styles } from "./styles";

type PdfPageProps = { heading: string; generatedOn: string; children: ReactNode };

/** A4, with the church branding above and page numbers below on every page. */
export function PdfPage({ heading, generatedOn, children }: PdfPageProps) {
  return (
    <Page size="A4" style={styles.page}>
      <View style={styles.header} fixed>
        <Text style={styles.brandName}>Atrium</Text>
        <Text style={styles.soft}>{heading}</Text>
      </View>
      {/* This comes before the content, because anything after it is moved to the last page. */}
      <View style={styles.footer} fixed>
        <Text>Citizens of Light Church. Generated {generatedOn}.</Text>
        <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
      </View>
      {children}
    </Page>
  );
}
