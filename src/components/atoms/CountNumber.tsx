import { cn } from "@/lib/utils";

type CountNumberProps = { value: number; className?: string };

export function CountNumber({ value, className }: CountNumberProps) {
  return (
    // The key makes a changed number a new one, so it pops when the page refreshes itself.
    <span key={value} className={cn("pop inline-block w-fit origin-left font-display text-4xl leading-none tabular-nums", className)}>
      {value.toLocaleString("en-GB")}
    </span>
  );
}
