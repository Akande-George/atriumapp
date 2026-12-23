import type { Metadata } from "next";
import { EmptyState } from "@/components/molecules/EmptyState";
import { AttendanceHistory } from "@/components/organisms/AttendanceHistory";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { data } from "@/data";
import { requirePage } from "@/features/session";

export const metadata: Metadata = { title: "My attendance" };

export default async function MyAttendancePage() {
  const actor = await requirePage("attendance.own");
  const history = await data.workers.mine(actor);
  return (
    <ListPageTemplate title="My attendance" description="Everyone who works in your campus can see this too, on your worker record.">
      {history ? (
        <AttendanceHistory
          percentage={history.percentage}
          entries={history.entries.map((entry) => ({
            ...entry,
            detail: [entry.serviceName, entry.place, entry.arrivalTime && `arrived ${entry.arrivalTime}`].filter(Boolean).join(", "),
          }))}
        />
      ) : (
        <EmptyState title="Your account is not linked yet" description="Ask a campus admin to link it to your worker profile." />
      )}
    </ListPageTemplate>
  );
}
