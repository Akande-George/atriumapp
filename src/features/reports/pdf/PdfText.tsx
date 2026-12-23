import { Text, View } from "@react-pdf/renderer";
import { styles } from "./styles";

type PdfTextProps = { title: string; text: string | null };

/** A heading and what was written under it. Left out when nothing was written. */
export function PdfText({ title, text }: PdfTextProps) {
  if (!text) return null;
  return (
    // Short text stays with its heading. Long text may run on to the next page.
    <View wrap={text.length > 600}>
      <Text style={styles.heading}>{title}</Text>
      <Text orphans={3}>{text.normalize("NFC")}</Text>
    </View>
  );
}
