import { cn } from "@/lib/utils";

type LogoProps = { campusText?: string; className?: string };

/** The Atrium name. There is no logo picture for now. */
export function Logo({ campusText, className }: LogoProps) {
  return (
    <span className={cn("inline-flex flex-col", className)}>
      <span className="font-display text-xl leading-none tracking-wide">Atrium</span>
      {campusText ? <span className="mt-1 text-xs leading-none text-muted-foreground">{campusText}</span> : null}
    </span>
  );
}
