import Link from "next/link";
import type { LessonEntry } from "@/components/molecules/LessonRow";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { addDays, formatDate, mondayOf } from "@/lib/dates";
import { LESSON_STATUS_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

type LessonCalendarProps = { from: string; to: string; today: string; lessons: LessonEntry[] };

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** One month, Monday to Sunday. It scrolls sideways on a phone, where the list view is easier. */
export function LessonCalendar({ from, to, today, lessons }: LessonCalendarProps) {
  const weeks: string[][] = [];
  for (let monday = mondayOf(from); monday <= to; monday = addDays(monday, 7)) weeks.push(WEEKDAYS.map((_, index) => addDays(monday, index)));
  return (
    <div className="rounded-xl border">
      <Table className="min-w-3xl table-fixed">
        <TableHeader>
          <TableRow>
            {WEEKDAYS.map((name) => (
              <TableHead key={name}>{name}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {weeks.map((week) => (
            <TableRow key={week[0]}>
              {week.map((date) => {
                const inMonth = date >= from && date <= to;
                return (
                  <TableCell key={date} className={cn("h-24 align-top whitespace-normal", date === today && "bg-accent")}>
                    {inMonth ? (
                      <span className={cn("text-sm tabular-nums", date === today ? "font-bold" : "text-muted-foreground")}>
                        <span aria-hidden>{Number(date.slice(8))}</span>
                        <span className="sr-only">
                          {formatDate(date)}
                          {date === today ? ", today" : ""}
                        </span>
                      </span>
                    ) : null}
                    {lessons
                      .filter((lesson) => inMonth && lesson.date === date)
                      .map((lesson) => (
                        <Link
                          key={lesson.id}
                          href={`/lessons/${lesson.id}`}
                          className="mt-1 block min-h-11 rounded-md bg-muted px-2 py-1 text-sm leading-snug break-words outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring"
                        >
                          <span className="font-medium">{lesson.topic}</span>
                          <span className="block text-xs text-muted-foreground">
                            {[lesson.schoolClass?.name, LESSON_STATUS_LABELS[lesson.status]].filter(Boolean).join(", ")}
                          </span>
                        </Link>
                      ))}
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
