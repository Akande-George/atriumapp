import Link from "next/link";
import { ClassTag } from "@/components/atoms/ClassTag";
import { StatusDot } from "@/components/atoms/StatusDot";
import type { ClassGroup } from "@/lib/class-groups";
import { formatDate } from "@/lib/dates";
import { LESSON_STATUS_LABELS, LESSON_TONES } from "@/lib/labels";
import type { LessonStatus } from "@/types";

export type LessonEntry = {
  id: string;
  topic: string;
  biblePassage: string | null;
  seriesTitle: string;
  date: string;
  status: LessonStatus;
  teacherName: string | null;
  schoolClass: { name: string; group: ClassGroup } | null;
};
type LessonRowProps = { lesson: LessonEntry; showSeries?: boolean; /** Off where the date is already written above the list. */ showDate?: boolean };

export function LessonRow({ lesson, showSeries = false, showDate = true }: LessonRowProps) {
  return (
    <Link
      href={`/lessons/${lesson.id}`}
      className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring"
    >
      {showDate ? <span className="w-24 shrink-0 text-sm font-medium tabular-nums">{formatDate(lesson.date, "day")}</span> : null}
      <span className="min-w-0 flex-1 basis-48">
        <span className="block font-medium break-words">{lesson.topic}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          {lesson.schoolClass ? <ClassTag name={lesson.schoolClass.name} group={lesson.schoolClass.group} /> : null}
          {[lesson.biblePassage, showSeries ? lesson.seriesTitle : null, lesson.teacherName].filter(Boolean).join(" · ")}
        </span>
      </span>
      <StatusDot tone={LESSON_TONES[lesson.status]} label={LESSON_STATUS_LABELS[lesson.status]} />
    </Link>
  );
}
