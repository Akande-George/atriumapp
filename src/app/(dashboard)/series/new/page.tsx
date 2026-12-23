import type { Metadata } from "next";
import { SeriesForm } from "@/components/organisms/SeriesForm";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { saveSeriesAction } from "@/features/series/actions";
import { seriesClassOptions } from "@/features/series/form-options";
import { requirePage } from "@/features/session";

export const metadata: Metadata = { title: "New series" };

export default async function NewSeriesPage() {
  const actor = await requirePage("series.manage");
  const classes = await seriesClassOptions(actor);
  return (
    <DetailPageTemplate
      back={{ href: "/series", label: "Sermon series" }}
      title="New series"
      summary={actor.campusId ? undefined : <p className="text-muted-foreground">This series will be shared with every campus.</p>}
    >
      <SeriesForm
        hasImage={false}
        classes={classes}
        initial={{
          title: "",
          season: "",
          theme: "",
          description: "",
          startDate: "",
          endDate: "",
          classIds: classes.map((item) => item.value),
        }}
        save={saveSeriesAction}
      />
    </DetailPageTemplate>
  );
}
