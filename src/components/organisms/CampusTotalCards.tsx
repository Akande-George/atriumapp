import { HandHeartIcon, LogInIcon, SparklesIcon, UsersIcon } from "lucide-react";
import { StatCard } from "@/components/molecules/StatCard";

type CampusTotalCardsProps = {
  campuses: { services: number; attendance: number; firstTimers: number; workersServed: number; signedInNow: number }[];
};

/** The four totals for all campuses together. */
export function CampusTotalCards({ campuses }: CampusTotalCardsProps) {
  const total = (key: "attendance" | "firstTimers" | "workersServed" | "signedInNow") => campuses.reduce((sum, item) => sum + item[key], 0);
  const withServices = campuses.filter((item) => item.services > 0).length;
  return (
    <div role="group" aria-label="Totals for all campuses" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <StatCard label="Total attendance" icon={UsersIcon} value={total("attendance")} note={`${withServices} of ${campuses.length} campuses`} />
      <StatCard label="First-timers" icon={SparklesIcon} value={total("firstTimers")} />
      <StatCard label="Workers present" icon={HandHeartIcon} value={total("workersServed")} />
      <StatCard label="Signed in now" icon={LogInIcon} value={total("signedInNow")} />
    </div>
  );
}
