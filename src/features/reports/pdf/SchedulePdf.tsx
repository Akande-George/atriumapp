import { Document, Text, View } from "@react-pdf/renderer";
import type { Schedule } from "@/data/contracts";
import { formatDate } from "@/lib/dates";
import { PdfPage } from "./PdfPage";
import { styles } from "./styles";

type SchedulePdfProps = { schedule: Schedule; generatedOn: string };

/** One page to send to the team. The first name in a row is the lead, in bold. */
export function SchedulePdf({ schedule, generatedOn }: SchedulePdfProps) {
  const { service, campusName, details, rows } = schedule;
  const facts = [
    { label: "Resumption time", value: details.arrivalTime },
    { label: "Dress code", value: details.dressCode },
  ].filter((item) => item.value);
  return (
    <Document title={`Duty schedule, ${campusName}, ${service.date}`} author="Citizens of Light Church" language="en">
      <PdfPage heading={campusName} generatedOn={generatedOn}>
        <Text style={styles.title}>Duty schedule</Text>
        <Text style={styles.strong}>
          {service.name}, {formatDate(service.date, "long")}, {service.startTime}
        </Text>
        {details.team ? <Text style={[styles.heading, { fontSize: 14 }]}>{details.team.normalize("NFC")}</Text> : null}
        <View style={{ marginTop: 10 }}>
          {rows.map((row) => (
            <View key={row.postId} style={[styles.row, { paddingVertical: 5 }]} wrap={false}>
              <Text style={[styles.cell, styles.strong]}>{row.name.normalize("NFC")}</Text>
              <Text style={[styles.cell, styles.first]}>
                {row.people.length === 0 ? "Nobody yet" : null}
                {row.people.map((person, index) => (
                  <Text key={person.workerId} style={index === 0 ? styles.strong : {}}>
                    {`${person.name.normalize("NFC")}${index < row.people.length - 1 ? ", " : ""}`}
                  </Text>
                ))}
              </Text>
            </View>
          ))}
        </View>
        {facts.map(({ label, value }) => (
          <Text key={label} style={{ marginTop: 12 }}>
            <Text style={styles.strong}>{label}: </Text>
            {value?.normalize("NFC")}
          </Text>
        ))}
        {details.note ? <Text style={[styles.strong, { marginTop: 12 }]}>{details.note.normalize("NFC")}</Text> : null}
      </PdfPage>
    </Document>
  );
}
