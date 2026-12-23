import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ClassTag } from "@/components/atoms/ClassTag";
import { StatusDot } from "@/components/atoms/StatusDot";
import { LessonRow } from "@/components/molecules/LessonRow";
import { PageSection } from "@/components/molecules/PageSection";
import { PagedItems } from "@/components/molecules/PagedItems";
import { SeriesActions } from "@/components/organisms/SeriesActions";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { archiveSeriesAction, duplicateSeriesAction, shareSeriesAction } from "@/features/series/actions";
import { loadOrStop, requirePage } from "@/features/session";
import { formatDate } from "@/lib/dates";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Series" };

export default async function SeriesDetailPage({ params }: PageProps<"/series/[id]">) {
  const actor = await requirePage("lessons.view");
  const { id } = await params;
  const series = await loadOrStop(data.series.get(actor, id));
  return (
    <DetailPageTemplate
      back={{ href: "/series", label: "Sermon series" }}
      title={series.title}
      summary={
        <div className="grid gap-2">
          {series.theme ? <p className="font-accent text-lg text-muted-foreground italic">{series.theme}</p> : null}
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              {formatDate(series.startDate)} to {formatDate(series.endDate)}
            </span>
            {series.season ? <span>{series.season}</span> : null}
            {series.isShared ? <StatusDot tone="info" label="Shared with all campuses" /> : null}
          </p>
        </div>
      }
      action={
        series.canEdit ? (
          <Button asChild variant="outline">
            <Link href={`/series/${id}/edit`}>Edit series</Link>
          </Button>
        ) : undefined
      }
    >
      {series.coverFileId ? (
        <div className="relative aspect-video max-w-2xl overflow-hidden rounded-xl bg-muted">
          <Image src={`/files/${series.coverFileId}`} alt={`Cover of ${series.title}`} fill unoptimized className="object-cover" />
        </div>
      ) : null}
      {series.description ? <p className="max-w-2xl break-words whitespace-pre-line">{series.description}</p> : null}
      <PageSection title="Classes">
        <ul className="flex flex-wrap gap-2">
          {series.classes.map((item) => (
            <li key={item.id}>
              <ClassTag name={item.name} group={item.group} className="text-sm" />
            </li>
          ))}
        </ul>
      </PageSection>
      <PageSection
        title="Lessons"
        action={
          series.canEdit ? (
            <Button asChild>
              <Link href={`/series/${id}/lessons/new`}>Add lesson</Link>
            </Button>
          ) : undefined
        }
      >
        {series.lessons.length === 0 ? (
          <p className="text-muted-foreground">No lessons yet.</p>
        ) : (
          <PagedItems as="ol" className="divide-y rounded-xl border">
            {series.lessons.map((lesson) => (
              <li key={lesson.id}>
                <LessonRow lesson={lesson} />
              </li>
            ))}
          </PagedItems>
        )}
      </PageSection>
      {can(actor, "series.manage") ? (
        <PageSection title="Manage this series">
          <SeriesActions
            seriesId={id}
            title={series.title}
            startDate={series.startDate}
            duplicate={duplicateSeriesAction}
            share={series.canShare ? shareSeriesAction : undefined}
            archive={series.canEdit ? archiveSeriesAction : undefined}
          />
        </PageSection>
      ) : null}
    </DetailPageTemplate>
  );
}
