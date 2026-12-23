import type { ReactNode } from "react";
import { CountNumber } from "@/components/atoms/CountNumber";

type StatCardProps = { label: string; value: number; note?: ReactNode };

export function StatCard({ label, value, note }: StatCardProps) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-card p-4">
      <span className="text-sm text-muted-foreground">{label}</span>
      <CountNumber value={value} />
      {note ? <span className="text-xs text-muted-foreground">{note}</span> : null}
    </div>
  );
}
