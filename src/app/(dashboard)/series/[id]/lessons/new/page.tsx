import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { LessonForm } from "@/components/organisms/LessonForm";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { data } from "@/data";
import { createLessonAction } from "@/features/series/actions";
import { loadOrStop, requirePage } from "@/features/session";
import { addDays } from "@/lib/dates";

export const metadata: Metadata = { title: "Add lesson" };

export default async function NewLessonPage({ params }: PageProps<"/series/[id]/lessons/new">) {
  const actor = await requirePage("series.manage");
  const { id } = await params;
  const series = await loadOrStop(data.series.get(actor, id));
  if (!series.canEdit) forbidden();
  const last = series.lessons.at(-1);
  return (
    <DetailPageTemplate back={{ href: `/series/${id}`, label: series.title }} title="Add lesson">
      <LessonForm
        classes={series.classes.map((item) => ({ value: item.id, label: item.name }))}
        initial={{
          topic: "",
          biblePassage: "",
          memoryVerse: "",
          aim: "",
          activity: "",
          materials: "",
          classId: "",
          // Lessons are weekly, so the next one is a good guess.
          date: last ? addDays(last.date, 7) : series.startDate,
        }}
        save={createLessonAction.bind(null, id)}
      />
    </DetailPageTemplate>
  );
}
