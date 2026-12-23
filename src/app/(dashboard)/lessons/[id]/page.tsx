import type { Metadata } from "next";
import Link from "next/link";
import { ClassTag } from "@/components/atoms/ClassTag";
import { StatusDot } from "@/components/atoms/StatusDot";
import { DetailList } from "@/components/molecules/DetailList";
import { PageSection } from "@/components/molecules/PageSection";
import { LessonFiles } from "@/components/organisms/LessonFiles";
import { LessonSchedule } from "@/components/organisms/LessonSchedule";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import {
  addLessonFileAction,
  moveLessonAction,
  removeLessonFileAction,
  setLessonTaughtAction,
  setLessonTeacherAction,
} from "@/features/series/actions";
import { loadOrStop, requirePage } from "@/features/session";
import { formatDate } from "@/lib/dates";
import { LESSON_STATUS_LABELS, LESSON_TONES } from "@/lib/labels";

export const metadata: Metadata = { title: "Lesson" };

export default async function LessonPage({ params }: PageProps<"/lessons/[id]">) {
  const actor = await requirePage("lessons.view");
  const { id } = await params;
  const lesson = await loadOrStop(data.lessons.get(actor, id));
  const workers = lesson.canSchedule && actor.campusId ? await data.workers.list(actor) : [];
  const { teacherWorkerId } = lesson;
  // A teacher from another block, or one who has stopped, is still named.
  const offered = workers.filter((item) => item.status === "active" || item.id === teacherWorkerId).map((item) => ({ value: item.id, label: item.fullName }));
  if (teacherWorkerId && !offered.some((item) => item.value === teacherWorkerId)) {
    offered.unshift({ value: teacherWorkerId, label: lesson.teacherName ?? "Another worker" });
  }

  return (
    <DetailPageTemplate
      back={{ href: `/series/${lesson.seriesId}`, label: lesson.seriesTitle }}
      title={lesson.topic}
      summary={
        <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span>{formatDate(lesson.date, "long")}</span>
          <StatusDot tone={LESSON_TONES[lesson.status]} label={LESSON_STATUS_LABELS[lesson.status]} />
          {lesson.schoolClass ? <ClassTag name={lesson.schoolClass.name} group={lesson.schoolClass.group} className="text-sm" /> : <span>Every class in the series</span>}
        </p>
      }
      action={
        lesson.canEdit ? (
          <Button asChild variant="outline">
            <Link href={`/lessons/${id}/edit`}>Edit lesson</Link>
          </Button>
        ) : undefined
      }
    >
      <DetailList
        items={[
          { label: "Bible passage", value: lesson.biblePassage },
          { label: "Memory verse", value: lesson.memoryVerse },
          { label: "Aim", value: lesson.aim },
          { label: "Activity", value: lesson.activity },
          { label: "Materials", value: lesson.materials },
          { label: "Teacher", value: lesson.teacherName },
        ]}
      />
      <PageSection title="Files">
        <LessonFiles
          lessonId={id}
          files={lesson.files}
          add={lesson.canEdit ? addLessonFileAction : undefined}
          remove={lesson.canEdit ? removeLessonFileAction : undefined}
        />
      </PageSection>
      {lesson.canSchedule && actor.campusId ? (
        <PageSection title="Plan" description={lesson.isShared ? "This is your campus's own plan. Other campuses are not changed." : undefined}>
          <LessonSchedule
            lessonId={id}
            date={lesson.date}
            status={lesson.status}
            teacherWorkerId={teacherWorkerId}
            workers={offered}
            setTeacher={setLessonTeacherAction}
            setTaught={setLessonTaughtAction}
            move={moveLessonAction}
          />
        </PageSection>
      ) : null}
    </DetailPageTemplate>
  );
}
