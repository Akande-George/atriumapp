import { cn } from "@/lib/utils";

type LogoProps = { campusText?: string; className?: string };

export function Logo({ campusText, className }: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <svg viewBox="0 0 32 32" aria-hidden className="size-9 shrink-0">
        <rect width="32" height="32" rx="8" className="fill-primary" />
        <path
          d="M7 26V15a9 9 0 0 1 18 0v11h-5V15a4 4 0 0 0-8 0v11z"
          className="fill-primary-foreground"
        />
      </svg>
      <span className="flex flex-col">
        <span className="font-display text-xl leading-none tracking-wide">Atrium</span>
        {campusText ? (
          <span className="mt-1 text-xs leading-none text-muted-foreground">{campusText}</span>
        ) : null}
      </span>
    </span>
  );
}
