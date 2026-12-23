import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { CountNumber } from "@/components/atoms/CountNumber";

type StatCardProps = { label: string; value: number; icon?: LucideIcon; note?: ReactNode };

export function StatCard({ label, value, icon: Icon, note }: StatCardProps) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-card p-4">
      <span className="flex items-start justify-between gap-2 text-sm text-muted-foreground">
        {label}
        {Icon ? <Icon aria-hidden className="size-5 shrink-0 text-brand-ink" /> : null}
      </span>
      <CountNumber value={value} />
      {note ? <span className="text-xs text-muted-foreground">{note}</span> : null}
    </div>
  );
}
