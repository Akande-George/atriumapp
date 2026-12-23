import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { SeriesForm } from "@/components/organisms/SeriesForm";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { data } from "@/data";
import { saveSeriesAction } from "@/features/series/actions";
import { seriesClassOptions } from "@/features/series/form-options";
import { loadOrStop, requirePage } from "@/features/session";

export const metadata: Metadata = { title: "Edit series" };

export default async function EditSeriesPage({ params }: PageProps<"/series/[id]/edit">) {
  const actor = await requirePage("series.manage");
  const { id } = await params;
  const [series, classes] = await Promise.all([loadOrStop(data.series.get(actor, id)), seriesClassOptions(actor)]);
  if (!series.canEdit) forbidden();
  return (
    <DetailPageTemplate back={{ href: `/series/${id}`, label: series.title }} title="Edit series">
      <SeriesForm
        id={id}
        hasImage={series.coverFileId !== null}
        classes={classes}
        initial={{
          title: series.title,
          season: series.season ?? "",
          theme: series.theme ?? "",
          description: series.description ?? "",
          startDate: series.startDate,
          endDate: series.endDate,
          classIds: series.classes.map((item) => item.id),
        }}
        save={saveSeriesAction}
      />
    </DetailPageTemplate>
  );
}
