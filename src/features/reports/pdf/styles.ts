import "server-only";
import { StyleSheet } from "@react-pdf/renderer";
import { BODY_FONT, DISPLAY_FONT } from "./fonts";

export const COLOURS = { orange: "#FF3D00", ink: "#1C1410", soft: "#665650", line: "#E4D9D4", tint: "#FFF1EC" };

export const styles = StyleSheet.create({
  page: { paddingTop: 84, paddingBottom: 60, paddingHorizontal: 40, fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.45, color: COLOURS.ink },
  header: {
    position: "absolute",
    top: 28,
    left: 40,
    right: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 10,
    borderBottomWidth: 2,
    borderBottomColor: COLOURS.orange,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 8 },
  brandName: { fontFamily: DISPLAY_FONT, fontSize: 15, lineHeight: 1.2 },
  // Measured from the top of the A4 page. Measured from the bottom, it shows on the last page only.
  footer: { position: "absolute", top: 804, left: 40, right: 40, flexDirection: "row", justifyContent: "space-between", fontSize: 8, color: COLOURS.soft },
  title: { fontFamily: DISPLAY_FONT, fontSize: 30, lineHeight: 1.2, marginBottom: 10 },
  heading: { fontSize: 12, fontWeight: 600, marginTop: 14, marginBottom: 4 },
  soft: { color: COLOURS.soft },
  strong: { fontWeight: 600 },
  small: { fontSize: 8.5 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  stat: { flexGrow: 1, flexBasis: 110, padding: 10, borderRadius: 6, backgroundColor: COLOURS.tint },
  statValue: { fontSize: 20, fontWeight: 600, lineHeight: 1.2 },
  row: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: COLOURS.line, paddingVertical: 2.5 },
  cell: { flex: 1, paddingRight: 6 },
  first: { flex: 2 },
  number: { textAlign: "right", paddingRight: 0 },
});
