import type { ClockTime, IsoDate } from "@/types";

const DAY_MS = 86_400_000;

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function parts(date: IsoDate): [number, number, number] {
  const [year, month, day] = date.split("-").map(Number);
  return [year, month, day];
}

function toUtc(date: IsoDate): number {
  const [year, month, day] = parts(date);
  return Date.UTC(year, month - 1, day);
}

const pad = (value: number) => String(value).padStart(2, "0");

/** A real day between 1900 and 2100. Years outside that are always a mistake, and very large ones cannot be saved. */
export function isRealDate(value: string): boolean {
  return /^(19|20)\d{2}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return new Date(toUtc(date) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

function zoned(timezone: string, now: Date): Record<string, string> {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return Object.fromEntries(formatter.formatToParts(now).map((part) => [part.type, part.value]));
}

/** Today's date where the campus is, not where the server is. */
export function todayIn(timezone: string, now: Date = new Date()): IsoDate {
  const { year, month, day } = zoned(timezone, now);
  return `${year}-${month}-${day}`;
}

export function clockIn(timezone: string, now: Date = new Date()): ClockTime {
  const { hour, minute } = zoned(timezone, now);
  return `${hour}:${minute}`;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** 29 February birthdays fall on 28 February when the year has no 29th. */
export function birthdayInYear(month: number, day: number, year: number): IsoDate {
  const shownDay = month === 2 && day === 29 && !isLeapYear(year) ? 28 : day;
  return `${year}-${pad(month)}-${pad(shownDay)}`;
}

export function ageOn(dateOfBirth: IsoDate, on: IsoDate): number {
  const [birthYear, month, day] = parts(dateOfBirth);
  const [year] = parts(on);
  const years = year - birthYear;
  return Math.max(0, on < birthdayInYear(month, day, year) ? years - 1 : years);
}

/** The first and last day of a month. */
export function monthRange(year: number, month: number): [IsoDate, IsoDate] {
  const next = month === 12 ? `${year + 1}-01-01` : `${year}-${pad(month + 1)}-01`;
  return [`${year}-${pad(month)}-01`, addDays(next, -1)];
}

export function mondayOf(date: IsoDate): IsoDate {
  const weekday = new Date(toUtc(date)).getUTCDay();
  return addDays(date, -((weekday + 6) % 7));
}

export function isoWeek(date: IsoDate): { year: number; week: number } {
  const thursday = addDays(mondayOf(date), 3);
  const [year] = parts(thursday);
  return { year, week: Math.floor(daysBetween(`${year}-01-01`, thursday) / 7) + 1 };
}

export function formatDate(date: IsoDate, style: "short" | "long" | "day" = "short"): string {
  const options: Intl.DateTimeFormatOptions =
    style === "long"
      ? { weekday: "long", day: "numeric", month: "long", year: "numeric" }
      : style === "day"
        ? { weekday: "short", day: "numeric", month: "short" }
        : { day: "numeric", month: "short", year: "numeric" };
  return new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(toUtc(date));
}
