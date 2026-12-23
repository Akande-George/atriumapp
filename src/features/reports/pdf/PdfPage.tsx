import { Page, Path, Rect, Svg, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { COLOURS, styles } from "./styles";

type PdfPageProps = { heading: string; generatedOn: string; children: ReactNode };

/** A4, with the church branding above and page numbers below on every page. */
export function PdfPage({ heading, generatedOn, children }: PdfPageProps) {
  return (
    <Page size="A4" style={styles.page}>
      <View style={styles.header} fixed>
        <View style={styles.brand}>
          <Svg viewBox="0 0 32 32" style={{ width: 24, height: 24 }}>
            <Rect width="32" height="32" rx="8" fill={COLOURS.orange} />
            <Path d="M7 26V15a9 9 0 0 1 18 0v11h-5V15a4 4 0 0 0-8 0v11z" fill={COLOURS.ink} />
          </Svg>
          <Text style={styles.brandName}>Atrium</Text>
        </View>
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
