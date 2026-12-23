import type { IsoDate, OverallNumbers, ServiceReportNumbers } from "@/types";
import { addDays, formatDate, isoWeek, mondayOf } from "./dates";

export const REPORT_REMINDER = "Reports hold numbers only. Do not write children's names, phone numbers or care notes.";

const pad = (value: number) => String(value).padStart(2, "0");

/** "Lagos (Maryland)" becomes "Lagos-Maryland". */
const forFile = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const isWeek = (from: IsoDate, to: IsoDate): boolean => mondayOf(from) === from && addDays(from, 6) === to;

export function serviceReportFileName(numbers: ServiceReportNumbers, version: number, sharesDay: boolean): string {
  const { campusName, date, serviceName } = numbers;
  return `${["Atrium", forFile(campusName), date, sharesDay && forFile(serviceName), version > 1 && `v${version}`].filter(Boolean).join("-")}.pdf`;
}

export function overallReportFileName(from: IsoDate, to: IsoDate, version: number): string {
  const { year, week } = isoWeek(from);
  const period = isWeek(from, to) ? `${year}-W${pad(week)}` : `${from}-to-${to}`;
  return `${["Atrium-All-Campuses", period, version > 1 && `v${version}`].filter(Boolean).join("-")}.pdf`;
}

export function periodLabel(from: IsoDate, to: IsoDate): string {
  const dates = `${formatDate(from)} to ${formatDate(to)}`;
  return isWeek(from, to) ? `Week ${isoWeek(from).week}, ${dates}` : dates;
}

/** "Up 5 from 40", "Down 2 from 40" or "Same as before". */
export function changeText(now: number, before: number): string {
  if (now === before) return `Same as before (${before})`;
  return `${now > before ? "Up" : "Down"} ${Math.abs(now - before)} from ${before}`;
}

export const versionLabel = (version: number, submittedOn: IsoDate): string =>
  version > 1 ? `Revised ${formatDate(submittedOn)}` : `Submitted ${formatDate(submittedOn)}`;

/** Short words to send with the PDF. Numbers only. */
export function serviceShareMessage({ logoText, date, serviceName, counts, workers }: ServiceReportNumbers): string {
  return [
    `${logoText} children's church report`,
    `${serviceName}, ${formatDate(date, "long")}`,
    `Children present: ${counts.present}. First-timers: ${counts.firstTimers}. Workers present: ${workers.present + workers.late}.`,
  ].join("\n");
}

export function overallShareMessage(numbers: OverallNumbers): string {
  return [
    "Children's church report, all campuses",
    periodLabel(numbers.from, numbers.to),
    `Total attendance: ${numbers.attendance}. First-timers: ${numbers.firstTimers}. Campuses included: ${numbers.includedCount} of ${numbers.campusCount}.`,
  ].join("\n");
}
