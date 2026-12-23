import { Text, View } from "@react-pdf/renderer";
import { styles } from "./styles";

type PdfTableProps = {
  title: string;
  /** The first column holds words. The others hold numbers. */
  columns: string[];
  rows: (string | number)[][];
};

export function PdfTable({ title, columns, rows }: PdfTableProps) {
  const line = (cells: (string | number)[], isHeading: boolean) =>
    cells.map((cell, index) => (
      <Text key={index} style={[styles.cell, index === 0 ? styles.first : styles.number, isHeading ? styles.strong : {}]}>
        {cell}
      </Text>
    ));
  return (
    <View>
      <Text style={styles.heading} minPresenceAhead={60}>
        {title}
      </Text>
      <View style={styles.row} wrap={false} minPresenceAhead={20}>
        {line(columns, true)}
      </View>
      {rows.map((cells, index) => (
        <View key={index} style={styles.row} wrap={false}>
          {line(cells, false)}
        </View>
      ))}
    </View>
  );
}
