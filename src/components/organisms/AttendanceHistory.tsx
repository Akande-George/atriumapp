import { StatusDot, type StatusTone } from "@/components/atoms/StatusDot";
import { formatDate } from "@/lib/dates";
import { ATTENDANCE_LABELS } from "@/lib/labels";
import type { ChildAttendanceStatus } from "@/types";

type AttendanceHistoryProps = {
  percentage: number | null;
  entries: { serviceId: string; date: string; serviceName: string; className: string; status: ChildAttendanceStatus }[];
};

const TONES: Record<ChildAttendanceStatus, StatusTone> = { present: "success", absent: "danger", excused: "info" };
const SHOWN = 12;

export function AttendanceHistory({ percentage, entries }: AttendanceHistoryProps) {
  if (percentage === null && entries.length === 0) return <p className="text-muted-foreground">No closed services yet.</p>;
  return (
    <div className="grid grid-cols-1 gap-4">
      <p>
        {percentage === null ? null : <span className="font-display text-4xl leading-none tabular-nums">{percentage}%</span>}{" "}
        <span className="text-sm text-muted-foreground">
          of {entries.length === 1 ? "1 service" : `${entries.length} services`}. Excused services are left out of the percentage.
        </span>
      </p>
      <ol className="divide-y rounded-xl border">
        {entries.slice(0, SHOWN).map((entry) => (
          <li key={entry.serviceId} className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 px-4 py-2">
            <span>
              <span className="block">{formatDate(entry.date)}</span>
              <span className="block text-sm text-muted-foreground">
                {entry.serviceName}, {entry.className}
              </span>
            </span>
            <StatusDot tone={TONES[entry.status]} label={ATTENDANCE_LABELS[entry.status]} />
          </li>
        ))}
      </ol>
      {entries.length > SHOWN ? <p className="text-sm text-muted-foreground">Showing the last {SHOWN}.</p> : null}
    </div>
  );
}
