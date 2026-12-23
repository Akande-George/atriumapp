import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { StatusDot } from "@/components/atoms/StatusDot";
import { EmptyState } from "@/components/molecules/EmptyState";
import { PagedItems } from "@/components/molecules/PagedItems";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { requirePage } from "@/features/session";
import { formatDate } from "@/lib/dates";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Series" };

export default async function SeriesPage() {
  const actor = await requirePage("lessons.view");
  const series = await data.series.list(actor);
  return (
    <ListPageTemplate
      title="Sermon series"
      description={actor.campusId ? undefined : "A series made here is shared with every campus."}
      action={
        can(actor, "series.manage") ? (
          <Button asChild>
            <Link href="/series/new">New series</Link>
          </Button>
        ) : undefined
      }
    >
      {series.length === 0 ? (
        <EmptyState title="No series yet" description="Series appear here once they are planned." />
      ) : (
        <PagedItems className="grid gap-4 sm:grid-cols-2">
          {series.map((item) => (
            <li key={item.id}>
              <Link
                href={`/series/${item.id}`}
                className="grid h-full grid-cols-1 content-start overflow-hidden rounded-xl border bg-card outline-none hover:border-foreground/40 focus-visible:ring-3 focus-visible:ring-ring"
              >
                {item.coverFileId ? (
                  <span className="relative block aspect-video bg-muted">
                    <Image src={`/files/${item.coverFileId}`} alt="" fill unoptimized className="object-cover" />
                  </span>
                ) : null}
                <span className="grid gap-2 p-4">
                  <span className="text-lg leading-snug font-semibold break-words">{item.title}</span>
                  {item.theme ? <span className="font-accent text-muted-foreground italic">{item.theme}</span> : null}
                  <span className="text-sm text-muted-foreground">
                    {formatDate(item.startDate)} to {formatDate(item.endDate)}
                    {item.season ? `, ${item.season}` : ""}
                  </span>
                  <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    <span>{item.lessonCount === 1 ? "1 lesson" : `${item.lessonCount} lessons`}</span>
                    <span>{item.classes.length === 1 ? item.classes[0].name : `${item.classes.length} classes`}</span>
                    {item.isShared ? <StatusDot tone="info" label="All campuses" /> : null}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </PagedItems>
      )}
    </ListPageTemplate>
  );
}
