import { StatCard } from "@/components/molecules/StatCard";
import { ReportTable } from "@/components/organisms/ReportTable";

type CampusTotalsTableProps = {
  campuses: {
    campusId: string;
    name: string;
    services: number;
    attendance: number;
    firstTimers: number;
    workersServed: number;
    differentChildren: number;
    signedInNow: number;
  }[];
};

/** Totals for all campuses, then each one beside the others. A campus with no closed service says so. */
export function CampusTotalsTable({ campuses }: CampusTotalsTableProps) {
  const total = (key: "attendance" | "firstTimers" | "workersServed" | "signedInNow") => campuses.reduce((sum, item) => sum + item[key], 0);
  const withServices = campuses.filter((item) => item.services > 0).length;
  return (
    <div className="grid grid-cols-1 gap-6">
      <div role="group" aria-label="Totals for all campuses" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Total attendance" value={total("attendance")} note={`${withServices} of ${campuses.length} campuses`} />
        <StatCard label="First-timers" value={total("firstTimers")} />
        <StatCard label="Workers present" value={total("workersServed")} />
        <StatCard label="Signed in now" value={total("signedInNow")} />
      </div>
      <ReportTable
        columns={[
          { label: "Campus" },
          ...["Services", "Attendance", "Different children", "First-timers", "Workers", "Signed in now"].map((label) => ({ label, isNumber: true })),
        ]}
        rows={campuses.map((item) => ({
          key: item.campusId,
          cells:
            item.services > 0
              ? [item.name, item.services, item.attendance, item.differentChildren, item.firstTimers, item.workersServed, item.signedInNow]
              : [item.name, "None closed", "", "", "", "", item.signedInNow || ""],
        }))}
      />
    </div>
  );
}
