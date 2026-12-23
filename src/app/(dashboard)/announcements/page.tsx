import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/molecules/EmptyState";
import { AnnouncementList } from "@/components/organisms/AnnouncementList";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { archiveAnnouncementAction } from "@/features/announcements/actions";
import { requirePage } from "@/features/session";
import { campusSlug } from "@/lib/campus-link";

export const metadata: Metadata = { title: "Announcements" };

export default async function AnnouncementsPage() {
  const actor = await requirePage("announcements.manage");
  const [announcements, campus] = await Promise.all([
    data.announcements.list(actor),
    actor.campusId ? data.campuses.get(actor, actor.campusId) : null,
  ]);
  return (
    <ListPageTemplate
      title="Announcements"
      description={campus ? undefined : "New ones go to the campuses you choose."}
      action={
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/announcements/new">New announcement</Link>
          </Button>
          {campus ? (
            <Button asChild variant="outline">
              <Link href={`/notices/${campusSlug(campus.name)}`}>Parents&apos; page</Link>
            </Button>
          ) : null}
        </div>
      }
    >
      {announcements.length === 0 ? (
        <EmptyState title="No announcements yet" description="Write one for workers or for parents." />
      ) : (
        <AnnouncementList
          key={actor.campusId}
          items={announcements.map((item) => ({
            id: item.id,
            title: item.title,
            message: item.message,
            imageFileId: item.imageFileId,
            pinned: item.pinned,
            publishOn: item.publishOn,
            expiresOn: item.expiresOn,
            status: item.status,
            audienceLabel: item.audienceLabel,
            sentTo: item.campusId ? (campus ? null : item.campusNames[0]) : item.campusNames.join(", ") || "All campuses",
            canEdit: item.canEdit,
          }))}
          archive={archiveAnnouncementAction}
        />
      )}
    </ListPageTemplate>
  );
}
