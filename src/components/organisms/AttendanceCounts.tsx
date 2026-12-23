import { ClassTag } from "@/components/atoms/ClassTag";
import { StatCard } from "@/components/molecules/StatCard";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { countAttendance, type CountedChild } from "@/lib/attendance";
import type { ClassGroup } from "@/lib/class-groups";

type AttendanceCountsProps = {
  attendance: CountedChild[];
  classes: { id: string; name: string; group: ClassGroup }[];
  blocks: { id: string; name: string }[];
  part: "totals" | "breakdown";
};

export function AttendanceCounts({ attendance, classes, blocks, part }: AttendanceCountsProps) {
  const total = countAttendance(attendance);
  if (part === "totals") {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" role="group" aria-label="Attendance totals">
        <StatCard label="Present" value={total.present} note={total.notMarked > 0 ? `${total.notMarked} not marked` : undefined} />
        <StatCard label="Absent" value={total.absent} />
        <StatCard label="Excused" value={total.excused} />
        <StatCard label="First-timers" value={total.firstTimers} />
        <StatCard label="Boys" value={total.boys} />
        <StatCard label="Girls" value={total.girls} />
      </div>
    );
  }

  const blockRows = blocks.length > 1 ? blocks.map((block) => ({ ...block, of: attendance.filter((item) => item.blockId === block.id) })) : [];
  const numbers = (children: CountedChild[]) => {
    const { present, absent, excused, firstTimers } = countAttendance(children);
    return [present, absent, excused, firstTimers].map((value, index) => (
      <TableCell key={index} className="text-right tabular-nums">
        {value}
      </TableCell>
    ));
  };
  return (
    <div className="rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Class</TableHead>
            <TableHead className="text-right">Present</TableHead>
            <TableHead className="text-right">Absent</TableHead>
            <TableHead className="text-right">Excused</TableHead>
            <TableHead className="text-right">First-timers</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {classes.map((item) => (
            <TableRow key={item.id}>
              <TableCell>
                <ClassTag name={item.name} group={item.group} />
              </TableCell>
              {numbers(attendance.filter((child) => child.classId === item.id))}
            </TableRow>
          ))}
          {blockRows.map((block) => (
            <TableRow key={block.id} className="bg-muted/50 font-medium">
              <TableCell>{block.name}</TableCell>
              {numbers(block.of)}
            </TableRow>
          ))}
          <TableRow className="font-semibold">
            <TableCell>Total</TableCell>
            {numbers(attendance)}
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}
