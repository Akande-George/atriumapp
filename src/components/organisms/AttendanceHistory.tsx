import { StatusDot } from "@/components/atoms/StatusDot";
import { formatDate } from "@/lib/dates";
import { ATTENDANCE_TONES, WORKER_ATTENDANCE_LABELS } from "@/lib/labels";
import type { WorkerAttendanceStatus } from "@/types";

type AttendanceHistoryProps = {
  percentage: number | null;
  /** Children use the same statuses, without late. */
  entries: { serviceId: string; date: string; detail: string; status: WorkerAttendanceStatus }[];
};

const SHOWN = 12;

export function AttendanceHistory({ percentage, entries }: AttendanceHistoryProps) {
  if (percentage === null && entries.length === 0) return <p className="text-muted-foreground">No closed services yet.</p>;
  // The percentage goes by day, because a campus can hold several services in one day.
  const days = new Set(entries.map((entry) => entry.date)).size;
  return (
    <div className="grid grid-cols-1 gap-4">
      <p>
        {percentage === null ? null : <span className="font-display text-4xl leading-none tabular-nums">{percentage}%</span>}{" "}
        <span className="text-sm text-muted-foreground">
          of {days === 1 ? "1 day" : `${days} days`} with a service. Coming to any service counts for that day. Excused days are left out.
        </span>
      </p>
      <ol className="divide-y rounded-xl border">
        {entries.slice(0, SHOWN).map((entry) => (
          <li key={entry.serviceId} className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 px-4 py-2">
            <span>
              <span className="block">{formatDate(entry.date)}</span>
              <span className="block text-sm text-muted-foreground">{entry.detail}</span>
            </span>
            <StatusDot tone={ATTENDANCE_TONES[entry.status]} label={WORKER_ATTENDANCE_LABELS[entry.status]} />
          </li>
        ))}
      </ol>
      {entries.length > SHOWN ? <p className="text-sm text-muted-foreground">Showing the last {SHOWN}.</p> : null}
    </div>
  );
}
