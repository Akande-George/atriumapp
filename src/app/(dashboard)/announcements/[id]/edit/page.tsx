import type { Metadata } from "next";
import { AnnouncementForm } from "@/components/organisms/AnnouncementForm";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { data } from "@/data";
import { saveAnnouncementAction } from "@/features/announcements/actions";
import { announcementFormOptions } from "@/features/announcements/form-options";
import { loadOrStop, requirePage } from "@/features/session";

export const metadata: Metadata = { title: "Edit announcement" };

export default async function EditAnnouncementPage({ params }: PageProps<"/announcements/[id]/edit">) {
  const actor = await requirePage("announcements.manage");
  const { id } = await params;
  const item = await loadOrStop(data.announcements.get(actor, id));
  const options = await announcementFormOptions(actor, item.campusId);
  return (
    <DetailPageTemplate back={{ href: "/announcements", label: "Announcements" }} title="Edit announcement">
      <AnnouncementForm
        {...options}
        id={id}
        hasImage={item.imageFileId !== null}
        initial={{
          title: item.title,
          message: item.message,
          audience: item.audience,
          blockId: item.blockId ?? "",
          classId: item.classId ?? "",
          campusIds: item.campusIds,
          publishOn: item.publishOn,
          expiresOn: item.expiresOn ?? "",
          pinned: item.pinned,
          isDraft: item.isDraft,
        }}
        save={saveAnnouncementAction}
      />
    </DetailPageTemplate>
  );
}
