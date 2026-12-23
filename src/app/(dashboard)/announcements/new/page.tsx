import type { Metadata } from "next";
import { AnnouncementForm } from "@/components/organisms/AnnouncementForm";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { data } from "@/data";
import { saveAnnouncementAction } from "@/features/announcements/actions";
import { announcementFormOptions } from "@/features/announcements/form-options";
import { requirePage } from "@/features/session";
import { todayIn } from "@/lib/dates";

export const metadata: Metadata = { title: "New announcement" };

export default async function NewAnnouncementPage() {
  const actor = await requirePage("announcements.manage");
  const [options, campus] = await Promise.all([
    announcementFormOptions(actor, actor.campusId),
    actor.campusId ? data.campuses.get(actor, actor.campusId) : null,
  ]);
  return (
    <DetailPageTemplate back={{ href: "/announcements", label: "Announcements" }} title="New announcement">
      <AnnouncementForm
        {...options}
        hasImage={false}
        initial={{
          title: "",
          message: "",
          audience: "workers",
          blockId: "",
          classId: "",
          campusIds: [],
          publishOn: todayIn(campus?.timezone ?? "Africa/Lagos"),
          expiresOn: "",
          pinned: false,
          isDraft: false,
        }}
        save={saveAnnouncementAction}
      />
    </DetailPageTemplate>
  );
}
