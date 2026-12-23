import { cn } from "@/lib/utils";

type AgeBadgeProps = { years: number; className?: string };

export function AgeBadge({ years, className }: AgeBadgeProps) {
  const label = years < 1 ? "Under 1" : `${years} ${years === 1 ? "yr" : "yrs"}`;
  return (
    <span
      className={cn(
        "text-xs whitespace-nowrap text-muted-foreground tabular-nums",
        className,
      )}
    >
      {label}
    </span>
  );
}
