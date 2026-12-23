import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { PageSection } from "@/components/molecules/PageSection";
import { ArchiveLesson } from "@/components/organisms/ArchiveLesson";
import { LessonForm } from "@/components/organisms/LessonForm";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { data } from "@/data";
import { archiveLessonAction, updateLessonAction } from "@/features/series/actions";
import { loadOrStop, requirePage } from "@/features/session";

export const metadata: Metadata = { title: "Edit lesson" };

export default async function EditLessonPage({ params }: PageProps<"/lessons/[id]/edit">) {
  const actor = await requirePage("series.manage");
  const { id } = await params;
  const lesson = await loadOrStop(data.lessons.get(actor, id));
  if (!lesson.canEdit) forbidden();
  const series = await data.series.get(actor, lesson.seriesId);
  return (
    <DetailPageTemplate back={{ href: `/lessons/${id}`, label: lesson.topic }} title="Edit lesson">
      <LessonForm
        classes={series.classes.map((item) => ({ value: item.id, label: item.name }))}
        initial={{
          topic: lesson.topic,
          biblePassage: lesson.biblePassage ?? "",
          memoryVerse: lesson.memoryVerse ?? "",
          aim: lesson.aim ?? "",
          activity: lesson.activity ?? "",
          materials: lesson.materials ?? "",
          classId: lesson.classId ?? "",
        }}
        save={updateLessonAction.bind(null, id)}
      />
      <PageSection title="Remove this lesson">
        <ArchiveLesson lessonId={id} archive={archiveLessonAction} />
      </PageSection>
    </DetailPageTemplate>
  );
}
