import type { Metadata } from "next";
import Link from "next/link";
import { ContactButtons } from "@/components/molecules/ContactButtons";
import { EmptyState } from "@/components/molecules/EmptyState";
import { PagedItems } from "@/components/molecules/PagedItems";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { data } from "@/data";
import { requireCampusPage } from "@/features/session";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Follow-up" };

/** No child's name, because the message becomes part of a WhatsApp link. */
const MESSAGE = "Hello, we have missed your family at children's church. We hope all is well. Is there anything we can do to help?";

export default async function FollowUpPage() {
  const actor = await requireCampusPage("followUps.view");
  const { afterAbsences, children } = await data.attendance.followUps(actor);
  return (
    <DetailPageTemplate
      back={{ href: "/children", label: "Children" }}
      title="Follow-up"
      summary={
        <p className="text-muted-foreground">
          Children absent for {afterAbsences} service {afterAbsences === 1 ? "day" : "days or more in a row"}. Coming to any service counts for that day. Excused days are not counted.
        </p>
      }
    >
      {children.length === 0 ? (
        <EmptyState title="Nobody to follow up" description="Children appear here after they miss several service days in a row." />
      ) : (
        <PagedItems className="divide-y rounded-xl border">
          {children.map((child) => (
            <li key={child.childId} className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="min-w-0">
                <Link href={`/children/${child.childId}`} className="flex min-h-11 items-center font-medium underline-offset-4 hover:underline">
                  {child.name}
                </Link>
                <p className="text-sm">
                  {child.className}. Absent {child.absences} {child.absences === 1 ? "service day" : "service days in a row"}.
                </p>
                <p className="text-sm text-muted-foreground">
                  {child.lastPresent ? `Last here on ${formatDate(child.lastPresent)}` : "Not present yet"}. Parent: {child.guardianName}
                </p>
              </div>
              <ContactButtons name={child.guardianName} phone={child.guardianPhone} whatsapp={child.guardianWhatsapp} message={MESSAGE} />
            </li>
          ))}
        </PagedItems>
      )}
    </DetailPageTemplate>
  );
}
