import { CampusTotalCards } from "@/components/organisms/CampusTotalCards";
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
  return (
    <div className="grid grid-cols-1 gap-6">
      <CampusTotalCards campuses={campuses} />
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
