import { cn } from "@/lib/utils";

type CountNumberProps = { value: number; className?: string };

export function CountNumber({ value, className }: CountNumberProps) {
  return (
    <span className={cn("font-display text-4xl leading-none tabular-nums", className)}>
      {value.toLocaleString("en-GB")}
    </span>
  );
}
